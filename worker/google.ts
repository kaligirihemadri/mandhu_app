/* Verify Google Identity Services ID tokens using Google's public JWKS. */

export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

interface JwkSet {
  keys: Record<string, any>[];
}

const encoder = new TextEncoder();
const CERT_URL = 'https://www.googleapis.com/oauth2/v3/certs';

let cachedCerts: { jwks: JwkSet; expiresAt: number } | null = null;

function b64urlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function decodeJsonPart<T>(part: string): T {
  const text = new TextDecoder().decode(b64urlToBytes(part));
  return JSON.parse(text) as T;
}

async function fetchCerts(force = false): Promise<JwkSet> {
  const now = Date.now();
  if (!force && cachedCerts && cachedCerts.expiresAt > now) return cachedCerts.jwks;
  const res = await fetch(CERT_URL, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('Could not load Google signing keys.');
  const jwks = (await res.json()) as JwkSet;
  if (!Array.isArray(jwks.keys) || jwks.keys.length === 0) throw new Error('Google signing keys are empty.');
  const cacheControl = res.headers.get('cache-control') ?? '';
  const maxAge = Number(/max-age=(\d+)/i.exec(cacheControl)?.[1] ?? 3600);
  cachedCerts = { jwks, expiresAt: now + Math.max(300, maxAge) * 1000 };
  return jwks;
}

export async function verifyGoogleTokenWithJwks(
  token: string,
  clientId: string,
  jwks: JwkSet,
  nowMs = Date.now(),
): Promise<GoogleProfile> {
  if (!token || token.split('.').length !== 3) throw new Error('Invalid Google token.');
  if (!clientId) throw new Error('Google login is not configured.');

  const [headerPart, payloadPart, signaturePart] = token.split('.');
  const header = decodeJsonPart<{ alg?: string; kid?: string }>(headerPart);
  const claims = decodeJsonPart<{
    iss?: string; aud?: string | string[]; sub?: string; exp?: number; iat?: number;
    email?: string; email_verified?: boolean | string; name?: string; picture?: string;
  }>(payloadPart);

  if (header.alg !== 'RS256') throw new Error('Unsupported Google token algorithm.');
  const jwk = jwks.keys.find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('Google signing key not found.');

  const key = await crypto.subtle.importKey(
    'jwk',
    jwk as JsonWebKey,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const verified = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    b64urlToBytes(signaturePart),
    encoder.encode(`${headerPart}.${payloadPart}`),
  );
  if (!verified) throw new Error('Google token signature is invalid.');

  const issuer = claims.iss ?? '';
  if (issuer !== 'accounts.google.com' && issuer !== 'https://accounts.google.com') {
    throw new Error('Google token issuer is invalid.');
  }
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience.includes(clientId)) throw new Error('Google token audience is invalid.');
  const now = Math.floor(nowMs / 1000);
  if (!claims.exp || claims.exp <= now) throw new Error('Google token expired. Try again.');
  if (claims.iat && claims.iat > now + 300) throw new Error('Google token issued time is invalid.');
  const emailVerified = claims.email_verified === true || claims.email_verified === 'true';
  if (!emailVerified || !claims.email || !claims.sub) throw new Error('Google email is not verified.');
  if (!claims.name) throw new Error('Google account has no name.');

  return {
    sub: claims.sub,
    email: claims.email.toLowerCase(),
    name: claims.name.slice(0, 60),
    picture: typeof claims.picture === 'string' ? claims.picture.slice(0, 500) : undefined,
  };
}

export async function verifyGoogleIdToken(
  token: string,
  clientId: string,
  nowMs = Date.now(),
): Promise<GoogleProfile> {
  let jwks = await fetchCerts();
  try {
    return await verifyGoogleTokenWithJwks(token, clientId, jwks, nowMs);
  } catch (error) {
    // A key rotation can make the cached set stale. Refresh once before failing.
    if (!/signing key not found/i.test(String(error))) throw error;
    jwks = await fetchCerts(true);
    return verifyGoogleTokenWithJwks(token, clientId, jwks, nowMs);
  }
}
