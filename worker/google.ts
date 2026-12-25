/* Google sign-in profile and local ID token verification with Google's public keys. */
export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

type GoogleKey = { kid: string; kty: string; n: string; e: string; alg?: string };

const CERTS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const encoder = new TextEncoder();
const decoder = new TextDecoder();
let certs: { keys: GoogleKey[]; expiresAt: number } | null = null;

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function googleKeys(): Promise<GoogleKey[]> {
  if (certs && certs.expiresAt > Date.now()) return certs.keys;
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error(`Google certs HTTP ${res.status}`);
  const data: any = await res.json();
  const keys: GoogleKey[] = Array.isArray(data?.keys) ? data.keys : [];
  const maxAge = Number(/max-age=(\d+)/i.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 3600);
  certs = { keys, expiresAt: Date.now() + Math.max(60, Math.min(maxAge, 3600)) * 1000 };
  return keys;
}

/*
 * Fallback check when Supabase Auth cannot verify the Google ID token.
 * Checks the RS256 signature, issuer, audience (GOOGLE_CLIENT_ID), expiry and verified email.
 */
export async function verifyGoogleIdToken(credential: string, clientId: string): Promise<GoogleProfile | null> {
  if (!clientId) return null;
  const parts = credential.split('.');
  if (parts.length !== 3) return null;
  try {
    const header: any = JSON.parse(decoder.decode(base64UrlToBytes(parts[0])));
    if (header?.alg !== 'RS256') return null;
    const keys = await googleKeys();
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      base64UrlToBytes(parts[2]),
      encoder.encode(`${parts[0]}.${parts[1]}`),
    );
    if (!ok) return null;

    const claims: any = JSON.parse(decoder.decode(base64UrlToBytes(parts[1])));
    const iss = String(claims?.iss ?? '');
    if (iss !== 'accounts.google.com' && iss !== 'https://accounts.google.com') return null;
    const aud: unknown[] = Array.isArray(claims?.aud) ? claims.aud : [claims?.aud];
    if (!aud.includes(clientId)) return null;
    const exp = Number(claims?.exp ?? 0);
    if (!exp || exp * 1000 <= Date.now()) return null;
    if (claims?.email_verified !== true) return null;
    const sub = String(claims?.sub ?? '');
    const email = String(claims?.email ?? '').toLowerCase();
    if (!sub || !email) return null;
    const name = String(claims?.name ?? email.split('@')[0] ?? 'User').trim().slice(0, 60);
    const picture = typeof claims?.picture === 'string' ? claims.picture.slice(0, 500) : undefined;
    return { sub, email, name, picture };
  } catch {
    return null;
  }
}
