import { Hono, type Context } from 'hono';
import { createMiddleware } from 'hono/factory';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type {
  Address, AdminOverview, Category, HomeData, Order, Product, RiderAvailableOrder,
  RiderOverview, Role, Shop, ShopOverview, User,
} from '../shared/types';
import { CATEGORIES, ORDERS_DISABLED_MESSAGE, TERMS_VERSION } from '../shared/types';
import { DEFAULT_CENTER, haversineKm, travelMins } from '../shared/geo';
import { ensureDb, SHOP_COLORS } from './db';
import {
  SESSION_COOKIE, SESSION_TTL_MS, hashPassword, randomSalt, randomToken, safeEqual, sha256Hex,
  toUser, type UserRow,
} from './auth';
import { verifyGoogleIdToken, type GoogleProfile } from './google';
import type { SqlDb, SqlPrepared, SqlResult } from './sql';
import { cloudinaryConfig, isCloudinaryImageUrl, signCloudinaryUpload } from './uploads';
import {
  DELIVERY_FEE, MAX_CODE_ATTEMPTS, PLATFORM_FEE, SHOP_COMMISSION,
  ageOnDay, expireStaleOrders, inSaleWindow, istAt, istNow, loadOrder, loadOrderRows, loadOrders,
  mapAddress, mapProduct, readRules, timeToMinutes, type Viewer,
} from './orders';

type Bindings = {
  DB: SqlDb;
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  DEMO_SEED?: string;
  /* Local smoke tests only: set to '1' so order flow checks can run. Order placement is blocked by default. */
  TEST_ALLOW_ORDERS?: string;
  ADMIN_PHONE?: string; ADMIN_PASSWORD?: string; ADMIN_NAME?: string;
  GOOGLE_CLIENT_ID?: string;
  SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string;
  UPI_ID?: string;
  CLOUDINARY_CLOUD_NAME?: string; CLOUDINARY_API_KEY?: string; CLOUDINARY_API_SECRET?: string; CLOUDINARY_URL?: string;
};
type Variables = { user: UserRow };
type AppEnv = { Bindings: Bindings; Variables: Variables };
type Ctx = Context<AppEnv>;

class HttpError extends Error {
  status: number;
  code: string;
  extra?: Record<string, unknown>;
  constructor(status: number, code: string, message?: string, extra?: Record<string, unknown>) {
    super(message ?? code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const bad = (code: string, message: string, extra?: Record<string, unknown>) => new HttpError(400, code, message, extra);

const app = new Hono<AppEnv>();

/* Basic browser security headers on every response. */
app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=()');
});

/* Small in-memory rate limit for auth and upload endpoints (per IP, per isolate). */
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(c: Ctx, key: string, limit: number, windowMs: number) {
  const now = Date.now();
  if (rateBuckets.size > 5000) {
    for (const [k, v] of rateBuckets) if (v.resetAt <= now) rateBuckets.delete(k);
  }
  const ip = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
  const bucketKey = `${key}:${ip}`;
  const bucket = rateBuckets.get(bucketKey);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return;
  }
  if (bucket.count >= limit) {
    throw new HttpError(429, 'TOO_MANY_ATTEMPTS', 'Too many attempts. Wait a few minutes and try again.');
  }
  bucket.count++;
}

app.onError((err, c) => {
  if (err instanceof HttpError) {
    return c.json({ error: err.code, message: err.message, ...(err.extra ?? {}) }, err.status as 400);
  }
  console.error('API error', err);
  return c.json({ error: 'SERVER_ERROR', message: 'Something went wrong. Please try again.' }, 500);
});

app.use('/api/*', async (c, next) => {
  const method = c.req.method;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const origin = c.req.header('origin');
    if (origin) {
      let originHost = '';
      try { originHost = new URL(origin).host; } catch { /* ignore */ }
      // Behind a proxy the request URL can carry an internal host. The browser-set
      // Host / X-Forwarded-Host is the public host, so allow either of those too.
      const allowedHosts = new Set<string>();
      allowedHosts.add(new URL(c.req.url).host);
      const hostHeader = c.req.header('host');
      if (hostHeader) allowedHosts.add(hostHeader);
      const forwarded = c.req.header('x-forwarded-host');
      if (forwarded) allowedHosts.add(forwarded.split(',')[0].trim());
      if (!originHost || !allowedHosts.has(originHost)) {
        return c.json({ error: 'BAD_ORIGIN', message: 'Request origin is not allowed.' }, 403);
      }
    }
  }
  await next();
  c.header('Cache-Control', 'no-store');
});

app.use('/api/*', async (c, next) => {
  await ensureDb(c.env);
  await next();
});

const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) throw new HttpError(401, 'UNAUTHORIZED', 'Please log in to continue.');
  const hash = await sha256Hex(token);
  const row = await c.env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  ).bind(hash, Date.now()).first<UserRow & { blocked: number }>();
  if (!row) throw new HttpError(401, 'UNAUTHORIZED', 'Your session expired. Please log in again.');
  if (row.blocked) throw new HttpError(403, 'ACCOUNT_BLOCKED', 'This account is blocked. Contact support.');
  c.set('user', row);
  await next();
});

function needRole(c: Ctx, roles: Role[]) {
  const user = c.get('user');
  if (!user || !roles.includes(user.role)) {
    throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this screen.');
  }
  return user;
}

async function body<T = Record<string, any>>(c: Ctx): Promise<T> {
  try {
    const parsed = await c.req.json();
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad');
    return parsed as T;
  } catch {
    throw bad('BAD_REQUEST', 'Invalid request body.');
  }
}

const cleanText = (value: unknown, max = 160): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const validPhone = (value: string) => /^[6-9]\d{9}$/.test(value);
const validDay = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
};
const validCoord = (lat: unknown, lng: unknown) =>
  Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) &&
  Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180;
const googleClientId = (env: Bindings) => (env.GOOGLE_CLIENT_ID ?? '').trim();
const supabaseUrl = (env: Bindings) => (env.SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const supabaseAnonKey = (env: Bindings) => (env.SUPABASE_ANON_KEY ?? '').trim();

/*
 * Google sign-in is handled by Supabase Auth. The browser sends the Google ID token;
 * Supabase verifies it with the Google provider configured in the Supabase dashboard
 * and returns the Supabase user. We never trust the token without this server check.
 */
async function verifyGoogleWithSupabase(env: Bindings, credential: string): Promise<GoogleProfile | null> {
  const url = supabaseUrl(env);
  const key = supabaseAnonKey(env);
  if (!url || !key) return null;
  let res: Response;
  try {
    res = await fetch(`${url}/auth/v1/token?grant_type=id_token`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', id_token: credential }),
    });
  } catch {
    console.warn('[google-auth] Supabase auth service is not reachable.');
    return null;
  }
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 240);
    console.warn(`[google-auth] Supabase id_token check failed: HTTP ${res.status} ${detail}`);
    return null;
  }
  const data: any = await res.json().catch(() => null);
  const authUser = data?.user;
  if (!authUser?.id || !authUser?.email) return null;
  const meta = authUser.user_metadata ?? {};
  const googleSub = String(meta.provider_id || meta.sub || '').trim();
  const name = String(meta.full_name || meta.name || String(authUser.email).split('@')[0] || 'User').trim().slice(0, 60);
  const picture = typeof meta.avatar_url === 'string' ? meta.avatar_url : typeof meta.picture === 'string' ? meta.picture : undefined;
  return {
    sub: googleSub || String(authUser.id),
    email: String(authUser.email).toLowerCase(),
    name,
    picture: picture ? picture.slice(0, 500) : undefined,
  };
}
/* UPI collect ID from server settings. No placeholder: empty means UPI is off. */
const upiIdFromEnv = (env: Bindings) => {
  const value = (env.UPI_ID ?? '').trim();
  return /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(value) ? value : '';
};
function requireTerms(b: Record<string, any>) {
  if (b.acceptedTerms !== true || b.ageConfirmed !== true) {
    throw bad('TERMS_REQUIRED', 'Tick the 21+ age box and accept the Terms & Rules before you continue.');
  }
}

function requirePhoto(env: Bindings, value: unknown, code: string, message: string): string {
  const cloudName = cloudinaryConfig(env)?.cloudName;
  if (!isCloudinaryImageUrl(value, cloudName)) throw bad(code, message);
  return value.trim();
}

const UPLOAD_KINDS = ['shop', 'licence', 'rider', 'dl'];

type ShopFields = {
  shopName: string; licenceNo: string; area: string; address: string;
  lat: number; lng: number; licencePhotoUrl: string; photoUrl: string;
};

type RiderFields = { vehicleType: string; vehicleNo: string; dlNo: string; photoUrl: string; dlPhotoUrl: string };

function parseDob(b: Record<string, any>, minAge: number): string {
  const dob = cleanText(b.dob, 10);
  if (!validDay(dob)) throw bad('BAD_DOB', 'Enter your date of birth.');
  if (ageOnDay(dob, istNow().day) < minAge) {
    throw new HttpError(403, 'AGE_NOT_ELIGIBLE', `You must be at least ${minAge} years old to use this app.`);
  }
  return dob;
}

function parseShopFields(env: Bindings, b: Record<string, any>): ShopFields {
  const shopName = cleanText(b.shopName, 80);
  const licenceNo = cleanText(b.licenceNo, 40);
  const area = cleanText(b.area, 60);
  const address = cleanText(b.address, 180);
  if (shopName.length < 3) throw bad('BAD_SHOP_NAME', 'Enter the wine shop name.');
  if (licenceNo.length < 4) throw bad('BAD_LICENCE', 'Enter the excise licence number.');
  if (area.length < 2) throw bad('BAD_AREA', 'Enter the shop area.');
  if (address.length < 6) throw bad('BAD_ADDRESS', 'Enter the full shop address.');
  if (!validCoord(b.lat, b.lng) || Number(b.lat) === 0 || Number(b.lng) === 0) {
    throw bad('BAD_LOCATION', 'Allow location access or set the shop location on the map.');
  }
  return {
    shopName, licenceNo, area, address, lat: Number(b.lat), lng: Number(b.lng),
    licencePhotoUrl: requirePhoto(env, b.licencePhotoUrl, 'BAD_LICENCE_PHOTO', 'Upload a photo of the excise licence.'),
    photoUrl: requirePhoto(env, b.photoUrl, 'BAD_SHOP_PHOTO', 'Upload a real photo of your shop.'),
  };
}

function parseRiderFields(env: Bindings, b: Record<string, any>): RiderFields {
  const vehicleType = cleanText(b.vehicleType, 20);
  const vehicleNo = cleanText(b.vehicleNo, 24);
  const dlNo = cleanText(b.dlNo, 40);
  if (vehicleType.length < 3) throw bad('BAD_VEHICLE_TYPE', 'Choose your vehicle type.');
  if (vehicleNo.length < 4) throw bad('BAD_VEHICLE', 'Enter the vehicle number.');
  if (dlNo.length < 4) throw bad('BAD_DL', 'Enter the driving licence number.');
  return {
    vehicleType, vehicleNo: vehicleNo.toUpperCase(), dlNo: dlNo.toUpperCase(),
    photoUrl: requirePhoto(env, b.photoUrl, 'BAD_RIDER_PHOTO', 'Upload a clear photo of yourself.'),
    dlPhotoUrl: requirePhoto(env, b.dlPhotoUrl, 'BAD_DL_PHOTO', 'Upload a photo of your driving licence.'),
  };
}

async function oauthPending(env: Bindings, token: string) {
  if (!/^[a-f0-9]{32,128}$/i.test(token)) return null;
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare('SELECT * FROM oauth_pending WHERE token_hash = ?').bind(hash).first<any>();
  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    await env.DB.prepare('DELETE FROM oauth_pending WHERE token_hash = ?').bind(hash).run();
    return null;
  }
  return { ...row, tokenHash: hash };
}

async function sessionUser(env: Bindings, c: Ctx): Promise<UserRow | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;
  const hash = await sha256Hex(token);
  const row = await env.DB.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  ).bind(hash, Date.now()).first<UserRow & { blocked: number }>();
  return row && !row.blocked ? row : null;
}

async function setSession(c: Ctx, userId: string) {
  const token = randomToken(32);
  const hash = await sha256Hex(token);
  const now = Date.now();
  await c.env.DB.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
  ).bind(hash, userId, now + SESSION_TTL_MS, now).run();
  const forwardedProto = (c.req.header('x-forwarded-proto') ?? '').split(',')[0].trim().toLowerCase();
  const secure = forwardedProto ? forwardedProto === 'https' : c.req.url.startsWith('https:');
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure,
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

async function fullUser(env: Bindings, row: UserRow): Promise<User> {
  let status: User['status'] = null;
  let shopName: string | null = null;
  if (row.role === 'shop') {
    const shop = await env.DB.prepare('SELECT status, name FROM shops WHERE owner_id = ?').bind(row.id).first<{ status: string; name: string }>();
    status = (shop?.status as User['status']) ?? null;
    shopName = shop?.name ?? null;
  } else if (row.role === 'rider') {
    const rider = await env.DB.prepare('SELECT status FROM riders WHERE user_id = ?').bind(row.id).first<{ status: string }>();
    status = (rider?.status as User['status']) ?? null;
  }
  return toUser({ ...row, status, shop_name: shopName });
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

app.get('/api/auth/config', (c) => {
  const id = googleClientId(c.env);
  return c.json({
    googleClientId: id,
    googleConfigured: Boolean(id),
    uploadsConfigured: Boolean(cloudinaryConfig(c.env)),
    upiId: upiIdFromEnv(c.env),
    demoSeeded: c.env.DEMO_SEED === '1',
    termsVersion: TERMS_VERSION,
  });
});

app.post('/api/auth/google', async (c) => {
  rateLimit(c, 'google', 30, 10 * 60 * 1000);
  const id = googleClientId(c.env);
  if (!id) throw new HttpError(503, 'GOOGLE_NOT_CONFIGURED', 'Google login is not set up yet. Add GOOGLE_CLIENT_ID to enable it.');
  const b = await body(c);
  const credential = cleanText(b.credential, 8000);
  if (!credential) throw bad('BAD_GOOGLE_TOKEN', 'Google sign-in did not return a token. Try again.');
  const bySupabase = await verifyGoogleWithSupabase(c.env, credential).catch((error) => {
    if (error instanceof HttpError) throw error;
    console.warn('[google-auth] Supabase check error:', error instanceof Error ? error.message : String(error));
    return null;
  });
  /* Fallback: verify the Google ID token directly with Google's public keys and GOOGLE_CLIENT_ID. */
  const profile = bySupabase ?? await verifyGoogleIdToken(credential, id).catch(() => null);
  if (!profile) throw new HttpError(401, 'INVALID_GOOGLE_TOKEN', 'Google sign-in could not be verified. Please try again.');

  /* One Google account can have a customer, shop and rider account (one per role). */
  const requestedRole = cleanText(b.role, 12);
  const role = requestedRole === 'customer' || requestedRole === 'shop' || requestedRole === 'rider' ? requestedRole : null;
  const linked = role
    ? await c.env.DB.prepare('SELECT * FROM users WHERE google_sub = ? AND role = ?').bind(profile.sub, role).first<UserRow & { blocked: number }>()
    : await c.env.DB.prepare("SELECT * FROM users WHERE google_sub = ? ORDER BY CASE role WHEN 'customer' THEN 0 ELSE 1 END, created_at ASC LIMIT 1").bind(profile.sub).first<UserRow & { blocked: number }>();
  if (linked) {
    if (linked.blocked) throw new HttpError(403, 'ACCOUNT_BLOCKED', 'This account is blocked. Contact support.');
    await setSession(c, linked.id);
    return c.json({ user: await fullUser(c.env, linked) });
  }

  /* Legacy rows created before the direct Google check store the Supabase user id (a UUID).
     Relink them to the verified Google subject so the same account keeps working. */
  const legacy = profile.email
    ? (role
        ? await c.env.DB.prepare('SELECT * FROM users WHERE lower(email) = lower(?) AND role = ?').bind(profile.email, role).first<UserRow & { blocked: number }>()
        : await c.env.DB.prepare('SELECT * FROM users WHERE lower(email) = lower(?) ORDER BY created_at ASC LIMIT 1').bind(profile.email).first<UserRow & { blocked: number }>())
    : null;
  if (legacy && !legacy.blocked && legacy.google_sub && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(legacy.google_sub)) {
    await c.env.DB.prepare('UPDATE users SET google_sub = ?, picture = COALESCE(picture, ?) WHERE id = ?')
      .bind(profile.sub, profile.picture ?? null, legacy.id).run();
    await setSession(c, legacy.id);
    const row = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(legacy.id).first<UserRow>();
    return c.json({ user: await fullUser(c.env, row!) });
  }


  const now = Date.now();
  await c.env.DB.prepare('DELETE FROM oauth_pending WHERE expires_at < ?').bind(now).run();
  const token = randomToken(32);
  await c.env.DB.prepare(
    `INSERT INTO oauth_pending (token_hash, google_sub, email, name, picture, role, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(await sha256Hex(token), profile.sub, profile.email, profile.name, profile.picture ?? null, role, now + 10 * 60 * 1000, now).run();
  return c.json({
    needsProfile: true,
    pendingToken: token,
    profile: { name: profile.name, email: profile.email, picture: profile.picture ?? null },
  });
});

app.post('/api/auth/google/complete', async (c) => {
  rateLimit(c, 'google-complete', 20, 10 * 60 * 1000);
  const b = await body(c);
  const pending = await oauthPending(c.env, cleanText(b.pendingToken, 200));
  if (!pending) throw new HttpError(400, 'GOOGLE_SESSION_EXPIRED', 'Google sign-up expired. Tap Google login again.');
  requireTerms(b);

  const role = cleanText(b.role, 12);
  if (role !== 'customer' && role !== 'shop' && role !== 'rider') throw bad('BAD_ROLE', 'Choose Customer, Wine shop or Driver.');
  if (pending.role && pending.role !== role) throw bad('BAD_ROLE', 'Restart Google login from this app and try again.');
  const name = cleanText(b.name, 60) || pending.name;
  if (name.length < 2) throw bad('BAD_NAME', 'Please enter your full name.');
  const phone = cleanText(b.phone, 14);
  if (!validPhone(phone)) throw bad('BAD_PHONE', 'Enter a valid 10-digit mobile number. Mobile number is mandatory.');

  // Never link an existing account by mobile number alone. The number is not verified.
  // Checks are per role: the same person can have a customer, shop and rider account.
  const existingPhone = await c.env.DB.prepare('SELECT id, role, blocked FROM users WHERE phone = ? AND role = ?').bind(phone, role).first<{ id: string; role: string; blocked: number }>();
  if (existingPhone) {
    if (existingPhone.blocked) throw new HttpError(403, 'ACCOUNT_BLOCKED', 'This account is blocked. Contact support.');
    const label = existingPhone.role === 'shop' ? 'wine shop' : existingPhone.role === 'customer' ? 'customer' : existingPhone.role === 'rider' ? 'driver' : 'admin';
    throw new HttpError(409, 'PHONE_EXISTS', `This mobile number is already registered with a ${label} account. Log in with the Google account linked to it.`);
  }
  const existingGoogle = await c.env.DB.prepare('SELECT id FROM users WHERE google_sub = ? AND role = ?').bind(pending.google_sub, role).first();
  if (existingGoogle) throw new HttpError(409, 'GOOGLE_EXISTS', 'This Google account is already registered for this app. Tap Google login again.');
  const existingEmail = await c.env.DB.prepare('SELECT id FROM users WHERE lower(email) = lower(?) AND role = ?').bind(pending.email, role).first();
  if (existingEmail) throw new HttpError(409, 'EMAIL_EXISTS', 'This Google email is already linked to a ' + role + ' account.');

  const stateCode = 'AP';
  const rules = await readRules(c.env, stateCode);
  const dob = role === 'customer' ? parseDob(b, rules.minAge) : null;
  const shopFields = role === 'shop' ? parseShopFields(c.env, b) : null;
  const riderFields = role === 'rider' ? parseRiderFields(c.env, b) : null;

  const userId = `u-${crypto.randomUUID()}`;
  const salt = randomSalt();
  const hash = await hashPassword(randomToken(24), salt);
  const now = Date.now();
  const shopId = shopFields ? `shop-${crypto.randomUUID()}` : null;
  const statements: SqlPrepared[] = [
    c.env.DB.prepare(
      `INSERT INTO users (id, name, phone, role, dob, state_code, password_salt, password_hash,
         google_sub, email, picture, terms_accepted_at, terms_version, age_confirmed, blocked, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`,
    ).bind(userId, name, phone, role, dob, stateCode, salt, hash, pending.google_sub, pending.email, pending.picture ?? null, now, TERMS_VERSION, now),
  ];

  if (shopFields && shopId) {
    const color = SHOP_COLORS[Math.floor(Math.random() * SHOP_COLORS.length)];
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO shops (id, owner_id, name, area, address, licence_no, phone, photo_url, licence_photo_url,
           state_code, lat, lng, is_open, status, rating, prep_mins, color, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'PENDING', 4.5, 12, ?, ?)`,
      ).bind(shopId, userId, shopFields.shopName, shopFields.area, shopFields.address, shopFields.licenceNo, phone, shopFields.photoUrl, shopFields.licencePhotoUrl, stateCode, shopFields.lat, shopFields.lng, color, now),
    );
  }
  if (riderFields) {
    statements.push(
      c.env.DB.prepare(
        `INSERT INTO riders (user_id, vehicle_no, dl_no, vehicle_type, photo_url, dl_photo_url, is_online, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, 'PENDING', ?)`,
      ).bind(userId, riderFields.vehicleNo, riderFields.dlNo, riderFields.vehicleType, riderFields.photoUrl, riderFields.dlPhotoUrl, now),
    );
  }
  statements.push(c.env.DB.prepare('DELETE FROM oauth_pending WHERE token_hash = ?').bind(pending.tokenHash));

  try {
    await c.env.DB.batch(statements);
  } catch (error) {
    const text = String(error);
    if (/idx_users_role_email|users_email_key/i.test(text)) {
      throw new HttpError(409, 'EMAIL_EXISTS', 'This Google email is already linked to a ' + role + ' account.');
    }
    if (/idx_users_role_google_sub/i.test(text)) throw new HttpError(409, 'GOOGLE_EXISTS', 'This Google account is already registered for this app. Tap Google login again.');
    if (/duplicate key|unique|constraint/i.test(text)) throw new HttpError(409, 'PHONE_EXISTS', 'This mobile number is already registered for this app. Please log in.');
    throw error;
  }

  await setSession(c, userId);
  const row = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first<UserRow>();
  return c.json({ user: await fullUser(c.env, row!) });
});

app.post('/api/auth/accept-terms', requireAuth, async (c) => {
  const b = await body(c);
  requireTerms(b);
  const user = c.get('user');
  const now = Date.now();
  await c.env.DB.prepare(
    'UPDATE users SET terms_accepted_at = COALESCE(terms_accepted_at, ?), terms_version = ?, age_confirmed = 1 WHERE id = ?',
  ).bind(now, TERMS_VERSION, user.id).run();
  const row = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first<UserRow>();
  return c.json({ user: await fullUser(c.env, row!) });
});

app.post('/api/auth/login', async (c) => {
  rateLimit(c, 'login', 20, 10 * 60 * 1000);
  const b = await body(c);
  const phone = cleanText(b.phone, 14);
  const password = typeof b.password === 'string' ? b.password : '';
  if (!phone || !password) throw bad('BAD_LOGIN', 'Enter your phone number and password.');

  const row = await c.env.DB.prepare('SELECT * FROM users WHERE phone = ?').bind(phone).first<UserRow & { password_salt: string; password_hash: string; blocked: number }>();
  if (!row) throw new HttpError(401, 'WRONG_LOGIN', 'Phone number or password is wrong.');
  const hash = await hashPassword(password, row.password_salt);
  if (!safeEqual(hash, row.password_hash)) throw new HttpError(401, 'WRONG_LOGIN', 'Phone number or password is wrong.');
  if (row.blocked) throw new HttpError(403, 'ACCOUNT_BLOCKED', 'This account is blocked. Contact support.');
  if (row.role !== 'admin' && c.env.DEMO_SEED !== '1') {
    throw new HttpError(403, 'USE_GOOGLE', 'Use Continue with Google to log in.');
  }

  await setSession(c, row.id);
  return c.json({ user: await fullUser(c.env, row) });
});

app.post('/api/auth/logout', async (c) => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    const hash = await sha256Hex(token);
    await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(hash).run();
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, async (c) => {
  return c.json({ user: await fullUser(c.env, c.get('user')) });
});

app.post('/api/uploads/sign', async (c) => {
  rateLimit(c, 'upload-sign', 30, 10 * 60 * 1000);
  const config = cloudinaryConfig(c.env);
  if (!config) {
    throw new HttpError(503, 'UPLOADS_NOT_CONFIGURED', 'Photo upload is not set up yet. Add Cloudinary keys to enable uploads.');
  }
  const b = await body(c);
  const kind = cleanText(b.kind, 12);
  if (!UPLOAD_KINDS.includes(kind)) throw bad('BAD_UPLOAD_KIND', 'Unknown photo type.');

  const signedIn = await sessionUser(c.env, c);
  const hasPending = !signedIn && Boolean(await oauthPending(c.env, cleanText(b.pendingToken, 200)));
  if (!signedIn && !hasPending) throw new HttpError(401, 'UNAUTHORIZED', 'Start sign-up in the app before uploading photos.');
  if (signedIn) {
    const allowedKinds = signedIn.role === 'shop' ? ['shop', 'licence'] : signedIn.role === 'rider' ? ['rider', 'dl'] : [];
    if (!allowedKinds.includes(kind)) throw new HttpError(403, 'FORBIDDEN', 'This photo type is not allowed for your account.');
  }

  const folder = `bottleroute/${kind}`;
  const timestamp = Math.floor(Date.now() / 1000);
  const signed = await signCloudinaryUpload(config, folder, timestamp);
  return c.json(signed);
});

/* ------------------------------------------------------------------ */
/* Customer: home, addresses, orders                                    */
/* ------------------------------------------------------------------ */

app.get('/api/home', requireAuth, async (c) => {
  const user = c.get('user');
  await expireStaleOrders(c.env);
  const rules = await readRules(c.env, user.state_code || 'AP');

  const addrRows = await c.env.DB.prepare(
    'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at ASC',
  ).bind(user.id).all<any>();
  const addresses: Address[] = await Promise.all((addrRows.results ?? []).map(mapAddress));
  const center = addresses[0] ? { lat: addresses[0].lat, lng: addresses[0].lng } : DEFAULT_CENTER;

  const [shopRows, productRows, activeRows] = await Promise.all([
    c.env.DB.prepare(
      `SELECT s.*, (SELECT COUNT(*) FROM products p WHERE p.shop_id = s.id AND p.is_active = 1) AS product_count
       FROM shops s WHERE s.status = 'APPROVED' ORDER BY s.is_open DESC, s.rating DESC`,
    ).all<any>(),
    c.env.DB.prepare(
      `SELECT p.*, b.name AS brand_name, b.category, s.name AS shop_name
       FROM products p JOIN brands b ON b.id = p.brand_id JOIN shops s ON s.id = p.shop_id
       WHERE p.is_active = 1 AND b.approved = 1 AND s.status = 'APPROVED'
       ORDER BY b.name, p.size_ml`,
    ).all<any>(),
    loadOrderRows(
      c.env,
      `o.customer_id = ? AND o.status IN ('PLACED','ACCEPTED','PACKED','RIDER_ASSIGNED','PICKED_UP','ARRIVED')`,
      [user.id], 5,
    ),
  ]);

  const productsBy = new Map<string, Product[]>();
  for (const row of productRows.results ?? []) {
    const p = mapProduct(row);
    const list = productsBy.get(p.shopId) ?? [];
    list.push(p);
    productsBy.set(p.shopId, list);
  }

  const shops: Shop[] = (shopRows.results ?? []).map((row: any) => {
    const products = productsBy.get(row.id) ?? [];
    const dist = haversineKm(center, { lat: Number(row.lat), lng: Number(row.lng) });
    return {
      id: row.id,
      ownerId: row.owner_id,
      name: row.name,
      area: row.area,
      address: row.address,
      phone: row.phone ?? undefined,
      photoUrl: row.photo_url ?? null,
      licencePhotoUrl: row.licence_photo_url ?? null,
      rating: Number(row.rating),
      prepMins: Number(row.prep_mins),
      isOpen: Boolean(row.is_open),
      status: row.status,
      lat: Number(row.lat),
      lng: Number(row.lng),
      color: row.color,
      distanceKm: Math.round(dist * 10) / 10,
      etaMins: Number(row.prep_mins) + travelMins(dist),
      products,
    };
  }).sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || a.distanceKm - b.distanceKm);

  const activeOrders = await loadOrders(c.env, activeRows, { id: user.id, role: user.role });

  const data: HomeData = {
    user: await fullUser(c.env, user),
    rules,
    shops,
    addresses,
    activeOrders,
    defaultCoords: center,
  };
  return c.json(data);
});

app.post('/api/addresses', requireAuth, async (c) => {
  const user = c.get('user');
  const b = await body(c);
  const label = cleanText(b.label, 20) || 'Home';
  const line = cleanText(b.line, 180);
  const landmark = cleanText(b.landmark, 120);
  if (line.length < 6) throw bad('BAD_ADDRESS', 'Enter your house number and street.');
  if (!validCoord(b.lat, b.lng)) throw bad('BAD_COORDS', 'Address map location is not valid.');
  const count = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM addresses WHERE user_id = ?').bind(user.id).first<{ n: number }>();
  const isDefault = Number(count?.n ?? 0) === 0 ? 1 : 0;
  const id = `addr-${crypto.randomUUID()}`;
  await c.env.DB.prepare(
    `INSERT INTO addresses (id, user_id, label, line, landmark, lat, lng, is_default, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, user.id, label, line, landmark, Number(b.lat), Number(b.lng), isDefault, Date.now()).run();
  const rows = await c.env.DB.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at ASC').bind(user.id).all<any>();
  return c.json({ addresses: await Promise.all((rows.results ?? []).map(mapAddress)) });
});

app.delete('/api/addresses/:id', requireAuth, async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const address = await c.env.DB.prepare('SELECT * FROM addresses WHERE id = ? AND user_id = ?').bind(id, user.id).first<any>();
  if (!address) throw new HttpError(404, 'NOT_FOUND', 'Address not found.');
  await c.env.DB.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').bind(id, user.id).run();
  if (address.is_default) {
    const next = await c.env.DB.prepare('SELECT id FROM addresses WHERE user_id = ? ORDER BY created_at ASC LIMIT 1').bind(user.id).first<{ id: string }>();
    if (next) await c.env.DB.prepare('UPDATE addresses SET is_default = 1 WHERE id = ?').bind(next.id).run();
  }
  const rows = await c.env.DB.prepare('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at ASC').bind(user.id).all<any>();
  return c.json({ addresses: await Promise.all((rows.results ?? []).map(mapAddress)) });
});

app.get('/api/orders/mine', requireAuth, async (c) => {
  const user = c.get('user');
  await expireStaleOrders(c.env);
  const rows = await loadOrderRows(c.env, 'o.customer_id = ?', [user.id], 60);
  return c.json({ orders: await loadOrders(c.env, rows, { id: user.id, role: user.role }) });
});

app.post('/api/orders', requireAuth, async (c) => {
  const user = c.get('user');
  if (user.role !== 'customer') throw new HttpError(403, 'FORBIDDEN', 'Only customer accounts can place orders.');
  if (c.env.TEST_ALLOW_ORDERS !== '1') throw new HttpError(403, 'ORDERS_DISABLED', ORDERS_DISABLED_MESSAGE);
  const b = await body(c);
  const shopId = cleanText(b.shopId, 80);
  const addressId = cleanText(b.addressId, 80);
  const payMethod = b.payMethod === 'UPI' ? 'UPI' : b.payMethod === 'CASH' ? 'CASH' : null;
  const idempotencyKey = cleanText(b.idempotencyKey, 100) || randomToken(12);
  if (!payMethod) throw bad('BAD_PAYMENT', 'Choose Cash or UPI at door.');
  if (payMethod === 'UPI' && !upiIdFromEnv(c.env)) {
    throw new HttpError(409, 'UPI_NOT_AVAILABLE', 'UPI payment is not available right now. Choose cash at the door.');
  }
  if (!Array.isArray(b.items) || b.items.length === 0 || b.items.length > 30) throw bad('BAD_CART', 'Your cart is empty.');

  await expireStaleOrders(c.env);

  const existing = await c.env.DB.prepare(
    'SELECT id FROM orders WHERE customer_id = ? AND idempotency_key = ?',
  ).bind(user.id, idempotencyKey).first<{ id: string }>();
  if (existing) return c.json({ orderId: existing.id, duplicate: true });

  const shop = await c.env.DB.prepare('SELECT * FROM shops WHERE id = ?').bind(shopId).first<any>();
  if (!shop) throw new HttpError(404, 'SHOP_NOT_FOUND', 'This shop does not exist.');
  if (shop.status !== 'APPROVED') throw new HttpError(409, 'SHOP_CLOSED', 'This shop is not approved yet.');
  if (!shop.is_open) throw new HttpError(409, 'SHOP_CLOSED', 'This shop is closed right now. Choose another shop.');

  const now = Date.now();
  const ist = istAt(now);
  const rules = await readRules(c.env, shop.state_code || 'AP');
  if (!rules.deliveryEnabled) throw new HttpError(409, 'NOT_ALLOWED_IN_STATE', 'Delivery is switched off in this state right now.');
  if (!user.dob || ageOnDay(user.dob, ist.day) < rules.minAge) {
    throw new HttpError(403, 'AGE_NOT_ELIGIBLE', `You must be at least ${rules.minAge} years old to order.`);
  }
  if (!inSaleWindow(ist.minutes, rules.openTime, rules.closeTime)) {
    throw new HttpError(409, 'OUTSIDE_SALE_HOURS', `Orders are allowed only between ${rules.openTime} and ${rules.closeTime}.`);
  }
  if (rules.dryDays.includes(ist.day)) throw new HttpError(409, 'DRY_DAY', 'Today is a dry day. Orders are not allowed.');

  const address = await c.env.DB.prepare('SELECT * FROM addresses WHERE id = ? AND user_id = ?').bind(addressId, user.id).first<any>();
  if (!address) throw bad('BAD_ADDRESS', 'Select a delivery address.');

  const qtyBy = new Map<string, number>();
  for (const item of b.items) {
    const pid = cleanText(item?.productId, 100);
    const qty = Number(item?.qty);
    if (!pid || !Number.isInteger(qty) || qty < 1 || qty > 12) throw bad('BAD_CART', 'Cart has an invalid quantity.');
    qtyBy.set(pid, (qtyBy.get(pid) ?? 0) + qty);
    if ((qtyBy.get(pid) ?? 0) > 12) throw bad('BAD_CART', 'Too many bottles of one item.');
  }
  const ids = Array.from(qtyBy.keys());
  const placeholders = ids.map(() => '?').join(',');
  const prodRows = await c.env.DB.prepare(
    `SELECT p.*, b.name AS brand_name, b.category, b.approved AS brand_approved
     FROM products p JOIN brands b ON b.id = p.brand_id
     WHERE p.shop_id = ? AND p.id IN (${placeholders})`,
  ).bind(shopId, ...ids).all<any>();
  const products = prodRows.results ?? [];
  if (products.length !== ids.length) throw bad('BAD_CART', 'Some items are not sold by this shop.');

  let itemsTotal = 0;
  let beer = 0;
  let spirit = 0;
  const lines: { product: any; qty: number }[] = [];
  for (const p of products) {
    const qty = qtyBy.get(p.id)!;
    if (!p.is_active || !p.brand_approved) throw new HttpError(409, 'ITEM_UNAVAILABLE', `${p.brand_name} is not available right now.`);
    if (Number(p.stock) < qty) throw new HttpError(409, 'OUT_OF_STOCK', `${p.brand_name} ${p.size_ml}ml has only ${p.stock} left.`);
    if (p.category === 'beer') beer += qty; else spirit += qty;
    itemsTotal += Number(p.price) * qty;
    lines.push({ product: p, qty });
  }
  if (beer > rules.maxBeer) throw new HttpError(409, 'QUANTITY_LIMIT', `Maximum ${rules.maxBeer} beer bottles per order.`);
  if (spirit > rules.maxSpirit) throw new HttpError(409, 'QUANTITY_LIMIT', `Maximum ${rules.maxSpirit} spirit or wine bottles per order.`);

  const total = itemsTotal + DELIVERY_FEE + PLATFORM_FEE;
  const shopShare = Math.round(itemsTotal * (1 - SHOP_COMMISSION));
  const riderShare = DELIVERY_FEE;
  const platformShare = total - shopShare - riderShare;
  const orderId = `ord-${crypto.randomUUID()}`;
  const code = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000));

  const statements: SqlPrepared[] = [
    c.env.DB.prepare(
      `INSERT INTO orders (id, customer_id, shop_id, status, drop_text, drop_landmark, drop_lat, drop_lng, drop_phone,
         items_total, delivery_fee, platform_fee, total, pay_method, paid, idempotency_key, created_at)
       VALUES (?, ?, ?, 'PLACED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
    ).bind(
      orderId, user.id, shopId, address.line, address.landmark ?? '', Number(address.lat), Number(address.lng),
      user.phone, itemsTotal, DELIVERY_FEE, PLATFORM_FEE, total, payMethod, idempotencyKey, now,
    ),
    ...lines.map(({ product, qty }) =>
      c.env.DB.prepare(
        `INSERT INTO order_items (order_id, product_id, brand_name, category, size_ml, qty, unit_price)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(orderId, product.id, product.brand_name, product.category, Number(product.size_ml), qty, Number(product.price)),
    ),
    ...lines.map(({ product, qty }) =>
      c.env.DB.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND shop_id = ?').bind(qty, product.id, shopId),
    ),
    c.env.DB.prepare('INSERT INTO delivery_codes (order_id, customer_id, code, attempts) VALUES (?, ?, ?, 0)').bind(orderId, user.id, code),
    c.env.DB.prepare(
      'INSERT INTO ledger (order_id, shop_share, rider_share, platform_share, cash_collected, settled, created_at) VALUES (?, ?, ?, ?, 0, 0, ?)',
    ).bind(orderId, shopShare, riderShare, platformShare, now),
  ];

  try {
    await c.env.DB.batch(statements);
  } catch (error) {
    const text = String(error);
    if (/idempotency|idx_orders_idem|duplicate key/i.test(text)) {
      const again = await c.env.DB.prepare('SELECT id FROM orders WHERE customer_id = ? AND idempotency_key = ?').bind(user.id, idempotencyKey).first<{ id: string }>();
      if (again) return c.json({ orderId: again.id, duplicate: true });
    }
    if (/CHECK constraint|stock|constraint failed/i.test(text)) {
      throw new HttpError(409, 'OUT_OF_STOCK', 'A bottle just sold out. Please review your cart and try again.');
    }
    throw error;
  }

  return c.json({ orderId, total });
});

app.get('/api/orders/:id', requireAuth, async (c) => {
  const user = c.get('user');
  await expireStaleOrders(c.env);
  const order = await loadOrder(c.env, c.req.param('id'), { id: user.id, role: user.role });
  if (!order) throw new HttpError(404, 'NOT_FOUND', 'Order not found.');
  let allowed = false;
  if (user.role === 'customer') allowed = order.customerId === user.id;
  else if (user.role === 'rider') allowed = order.riderId === user.id;
  else if (user.role === 'admin') allowed = true;
  else if (user.role === 'shop') {
    const shop = await c.env.DB.prepare('SELECT owner_id FROM shops WHERE id = ?').bind(order.shopId).first<{ owner_id: string }>();
    allowed = shop?.owner_id === user.id;
  }
  if (!allowed) throw new HttpError(403, 'FORBIDDEN', 'You cannot view this order.');
  return c.json({ order });
});

app.post('/api/orders/:id/cancel', requireAuth, async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const b = await body(c).catch(() => ({} as any));
  const reason = cleanText(b.reason, 120) || 'Cancelled by customer';
  const res = await c.env.DB.prepare(
    `UPDATE orders SET status = 'CANCELLED', cancel_reason = ?
     WHERE id = ? AND customer_id = ? AND status = 'PLACED'`,
  ).bind(reason, id, user.id).run();
  if (!res.meta.changes) throw new HttpError(409, 'NOT_ALLOWED', 'The shop already responded. This order can no longer be cancelled.');
  const order = await loadOrder(c.env, id, { id: user.id, role: user.role });
  return c.json({ order });
});

app.post('/api/orders/:id/report', requireAuth, async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const order = await c.env.DB.prepare('SELECT id, customer_id FROM orders WHERE id = ?').bind(id).first<{ id: string; customer_id: string }>();
  if (!order || order.customer_id !== user.id) throw new HttpError(404, 'NOT_FOUND', 'Order not found.');
  const b = await body(c);
  const category = cleanText(b.category, 40) || 'Other';
  const note = cleanText(b.note, 400);
  if (note.length < 3) throw bad('BAD_REPORT', 'Tell us what went wrong.');
  await c.env.DB.prepare(
    'INSERT INTO problem_reports (id, order_id, user_id, category, note, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).bind(`rep-${crypto.randomUUID()}`, id, user.id, category, note, 'OPEN', Date.now()).run();
  return c.json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Shop panel                                                           */
/* ------------------------------------------------------------------ */

async function ownedShop(c: Ctx) {
  const user = c.get('user');
  return c.env.DB.prepare('SELECT * FROM shops WHERE owner_id = ?').bind(user.id).first<any>();
}

app.get('/api/shop/overview', requireAuth, async (c) => {
  const user = needRole(c, ['shop']);
  const shop = await ownedShop(c);
  const empty: ShopOverview = {
    pending: true, shop: null, orders: [], products: [], brands: [],
    stats: { todayOrders: 0, todaySales: 0, todayShare: 0, pendingSettlement: 0, lowStock: 0, pendingCount: 0, preparingCount: 0 },
    serverNow: Date.now(),
  };
  if (!shop) return c.json(empty);
  const shopInfo = {
    id: shop.id, name: shop.name, area: shop.area, address: shop.address, licenceNo: shop.licence_no,
    phone: shop.phone ?? null, photoUrl: shop.photo_url ?? null, licencePhotoUrl: shop.licence_photo_url ?? null,
    isOpen: Boolean(shop.is_open), status: shop.status, lat: Number(shop.lat), lng: Number(shop.lng),
    rating: Number(shop.rating), prepMins: Number(shop.prep_mins),
  };
  if (shop.status !== 'APPROVED') {
    return c.json({ ...empty, shop: shopInfo, pendingStatus: shop.status } satisfies ShopOverview);
  }

  await expireStaleOrders(c.env);
  const [orderRows, prodRows, brandRows] = await Promise.all([
    loadOrderRows(c.env, 'o.shop_id = ?', [shop.id], 80),
    c.env.DB.prepare(
      `SELECT p.*, b.name AS brand_name, b.category FROM products p JOIN brands b ON b.id = p.brand_id
       WHERE p.shop_id = ? ORDER BY b.category, b.name, p.size_ml`,
    ).bind(shop.id).all<any>(),
    c.env.DB.prepare('SELECT id, name, category, approved FROM brands WHERE approved = 1 ORDER BY category, name').all<any>(),
  ]);
  const viewer: Viewer = { id: user.id, role: 'shop' };
  const orders = await loadOrders(c.env, orderRows, viewer);
  const products = (prodRows.results ?? []).map(mapProduct);
  const today = istNow().day;
  const dayStart = Date.parse(`${today}T00:00:00+05:30`);
  const dayEnd = dayStart + 24 * 60 * 60 * 1000;
  // Totals come from SQL over all orders, not from the 80-row display list.
  const shopShareRate = 1 - SHOP_COMMISSION;
  const [statsRow, pendingRow] = await Promise.all([
    c.env.DB.prepare(
      `SELECT
         COUNT(*) FILTER (WHERE created_at >= ? AND created_at < ? AND status NOT IN ('REJECTED','CANCELLED')) AS today_orders,
         COALESCE(SUM(items_total) FILTER (WHERE status = 'DELIVERED' AND delivered_at >= ? AND delivered_at < ?), 0) AS today_sales,
         COALESCE(SUM(FLOOR(items_total * ? + 0.5)) FILTER (WHERE status = 'DELIVERED' AND delivered_at >= ? AND delivered_at < ?), 0) AS today_share,
         COUNT(*) FILTER (WHERE status = 'PLACED') AS pending_count,
         COUNT(*) FILTER (WHERE status = 'ACCEPTED') AS preparing_count
       FROM orders WHERE shop_id = ?`,
    ).bind(dayStart, dayEnd, dayStart, dayEnd, shopShareRate, dayStart, dayEnd, shop.id).first<any>(),
    c.env.DB.prepare(
      `SELECT COALESCE(SUM(FLOOR(o.items_total * ? + 0.5)), 0) AS pending
       FROM ledger l JOIN orders o ON o.id = l.order_id
       WHERE o.shop_id = ? AND o.status = 'DELIVERED' AND l.settled = 0`,
    ).bind(shopShareRate, shop.id).first<any>(),
  ]);

  const data: ShopOverview = {
    pending: false,
    shop: shopInfo,
    orders,
    products,
    brands: (brandRows.results ?? []).map((b: any) => ({ id: b.id, name: b.name, category: b.category, approved: Boolean(b.approved) })),
    stats: {
      todayOrders: Number(statsRow?.today_orders ?? 0),
      todaySales: Number(statsRow?.today_sales ?? 0),
      todayShare: Number(statsRow?.today_share ?? 0),
      pendingSettlement: Number(pendingRow?.pending ?? 0),
      lowStock: products.filter((p) => p.isActive && p.stock <= 3).length,
      pendingCount: Number(statsRow?.pending_count ?? 0),
      preparingCount: Number(statsRow?.preparing_count ?? 0),
    },
    serverNow: Date.now(),
  };
  return c.json(data);
});

app.patch('/api/shop/profile', requireAuth, async (c) => {
  needRole(c, ['shop']);
  const shop = await ownedShop(c);
  if (!shop) throw new HttpError(404, 'NO_SHOP', 'No shop is linked to this account.');
  const b = await body(c);
  const name = b.name === undefined ? shop.name : cleanText(b.name, 80);
  const address = b.address === undefined ? shop.address : cleanText(b.address, 180);
  const area = b.area === undefined ? shop.area : cleanText(b.area, 60);
  const lat = b.lat === undefined ? Number(shop.lat) : Number(b.lat);
  const lng = b.lng === undefined ? Number(shop.lng) : Number(b.lng);
  const photoUrl = b.photoUrl === undefined ? shop.photo_url : (b.photoUrl === null ? null : requirePhoto(c.env, b.photoUrl, 'BAD_SHOP_PHOTO', 'Upload a valid shop photo.'));
  const licencePhotoUrl = b.licencePhotoUrl === undefined ? shop.licence_photo_url : (b.licencePhotoUrl === null ? null : requirePhoto(c.env, b.licencePhotoUrl, 'BAD_LICENCE_PHOTO', 'Upload a valid licence photo.'));
  if (name.length < 3) throw bad('BAD_SHOP_NAME', 'Enter the wine shop name.');
  if (address.length < 6) throw bad('BAD_ADDRESS', 'Enter the full shop address.');
  if (area.length < 2) throw bad('BAD_AREA', 'Enter the shop area.');
  if (!validCoord(lat, lng)) throw bad('BAD_LOCATION', 'Shop location is not valid.');
  // Any change to shop identity, location or photos needs admin approval again.
  const changed =
    name !== shop.name || address !== shop.address || area !== shop.area ||
    lat !== Number(shop.lat) || lng !== Number(shop.lng) ||
    (photoUrl ?? null) !== (shop.photo_url ?? null) || (licencePhotoUrl ?? null) !== (shop.licence_photo_url ?? null);
  const nextStatus = changed && shop.status === 'APPROVED' ? 'PENDING' : shop.status;
  const nextOpen = nextStatus === 'APPROVED' ? Number(shop.is_open) : 0;
  await c.env.DB.prepare(
    'UPDATE shops SET name = ?, address = ?, area = ?, lat = ?, lng = ?, photo_url = ?, licence_photo_url = ?, status = ?, is_open = ? WHERE id = ?',
  ).bind(name, address, area, lat, lng, photoUrl ?? null, licencePhotoUrl ?? null, nextStatus, nextOpen, shop.id).run();
  return c.json({ ok: true, status: nextStatus });
});

app.patch('/api/shop/settings', requireAuth, async (c) => {
  needRole(c, ['shop']);
  const shop = await ownedShop(c);
  if (!shop) throw new HttpError(404, 'NO_SHOP', 'No shop is linked to this account.');
  if (shop.status !== 'APPROVED') throw new HttpError(403, 'NOT_APPROVED', 'Your shop is not approved yet.');
  const b = await body(c);
  const isOpen = b.isOpen ? 1 : 0;
  await c.env.DB.prepare('UPDATE shops SET is_open = ? WHERE id = ?').bind(isOpen, shop.id).run();
  return c.json({ isOpen: Boolean(isOpen) });
});

type ShopAction = 'accept' | 'reject' | 'pack' | 'return';

app.post('/api/shop/orders/:id/:action', requireAuth, async (c) => {
  needRole(c, ['shop']);
  const shop = await ownedShop(c);
  if (!shop || shop.status !== 'APPROVED') throw new HttpError(403, 'NOT_APPROVED', 'Your shop is not approved.');
  const id = c.req.param('id');
  const action = c.req.param('action') as ShopAction;
  if (!['accept', 'reject', 'pack', 'return'].includes(action)) throw new HttpError(404, 'NOT_FOUND', 'Unknown action.');
  await expireStaleOrders(c.env);
  const now = Date.now();
  let res: SqlResult;

  if (action === 'accept') {
    res = await c.env.DB.prepare(
      `UPDATE orders SET status = 'ACCEPTED', accepted_at = ? WHERE id = ? AND shop_id = ? AND status = 'PLACED'`,
    ).bind(now, id, shop.id).run();
    if (!res.meta.changes) throw new HttpError(409, 'NOT_ALLOWED', 'This order is no longer waiting for acceptance.');
  } else if (action === 'reject') {
    const b = await body(c).catch(() => ({} as any));
    const reason = cleanText(b.reason, 140) || 'Shop rejected the order';
    res = await c.env.DB.prepare(
      `UPDATE orders SET status = 'REJECTED', reject_reason = ? WHERE id = ? AND shop_id = ? AND status = 'PLACED'`,
    ).bind(reason, id, shop.id).run();
    if (!res.meta.changes) throw new HttpError(409, 'NOT_ALLOWED', 'This order is no longer waiting for acceptance.');
  } else if (action === 'pack') {
    res = await c.env.DB.prepare(
      `UPDATE orders SET status = 'PACKED', packed_at = ? WHERE id = ? AND shop_id = ? AND status = 'ACCEPTED'`,
    ).bind(now, id, shop.id).run();
    if (!res.meta.changes) throw new HttpError(409, 'NOT_ALLOWED', 'Only accepted orders can be packed.');
  } else {
    res = await c.env.DB.prepare(
      `UPDATE orders SET status = 'RETURNED' WHERE id = ? AND shop_id = ? AND status = 'DELIVERY_FAILED'`,
    ).bind(id, shop.id).run();
    if (!res.meta.changes) throw new HttpError(409, 'NOT_ALLOWED', 'This order is not waiting for a return.');
  }
  const order = await loadOrder(c.env, id, { id: c.get('user').id, role: 'shop' });
  return c.json({ order });
});

app.post('/api/shop/products', requireAuth, async (c) => {
  needRole(c, ['shop']);
  const shop = await ownedShop(c);
  if (!shop || shop.status !== 'APPROVED') throw new HttpError(403, 'NOT_APPROVED', 'Your shop is not approved.');
  const b = await body(c);
  const brandId = cleanText(b.brandId, 80);
  const sizeMl = Number(b.sizeMl);
  const mrp = Math.round(Number(b.mrp));
  const price = Math.round(Number(b.price));
  const stock = Math.max(0, Math.floor(Number(b.stock)));
  if (!brandId) throw bad('BAD_BRAND', 'Choose a brand.');
  if (![180, 375, 650, 750, 1000].includes(sizeMl)) throw bad('BAD_SIZE', 'Choose a valid bottle size.');
  if (!(mrp > 0) || !(price > 0)) throw bad('BAD_PRICE', 'Enter a valid MRP and selling price.');
  if (price > mrp) throw bad('PRICE_ABOVE_MRP', 'Selling price cannot be more than MRP.');
  if (!Number.isFinite(stock) || stock > 500) throw bad('BAD_STOCK', 'Enter a valid stock count.');
  const brand = await c.env.DB.prepare('SELECT id FROM brands WHERE id = ? AND approved = 1').bind(brandId).first();
  if (!brand) throw bad('BAD_BRAND', 'This brand is not approved.');

  const id = `${shop.id}-${brandId}-${sizeMl}`;
  await c.env.DB.prepare(
    `INSERT INTO products (id, shop_id, brand_id, size_ml, mrp, price, stock, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1)
     ON CONFLICT(shop_id, brand_id, size_ml) DO UPDATE SET
       stock = products.stock + excluded.stock, mrp = excluded.mrp, price = excluded.price, is_active = 1`,
  ).bind(id, shop.id, brandId, sizeMl, mrp, price, stock).run();
  const row = await c.env.DB.prepare(
    `SELECT p.*, b.name AS brand_name, b.category FROM products p JOIN brands b ON b.id = p.brand_id
     WHERE p.shop_id = ? AND p.brand_id = ? AND p.size_ml = ?`,
  ).bind(shop.id, brandId, sizeMl).first<any>();
  return c.json({ product: mapProduct(row) });
});

app.patch('/api/shop/products/:id', requireAuth, async (c) => {
  needRole(c, ['shop']);
  const shop = await ownedShop(c);
  if (!shop || shop.status !== 'APPROVED') throw new HttpError(403, 'NOT_APPROVED', 'Your shop is not approved.');
  const id = c.req.param('id');
  const product = await c.env.DB.prepare('SELECT * FROM products WHERE id = ? AND shop_id = ?').bind(id, shop.id).first<any>();
  if (!product) throw new HttpError(404, 'NOT_FOUND', 'Item not found in your shop.');
  const b = await body(c);
  const stock = b.stock === undefined ? Number(product.stock) : Number(b.stock);
  const price = b.price === undefined ? Number(product.price) : Math.round(Number(b.price));
  const mrp = b.mrp === undefined ? Number(product.mrp) : Math.round(Number(b.mrp));
  const isActive = b.isActive === undefined ? Number(product.is_active) : b.isActive ? 1 : 0;
  if (!Number.isInteger(stock) || stock < 0 || stock > 500) throw bad('BAD_STOCK', 'Stock must be between 0 and 500.');
  if (!(price > 0) || !(mrp > 0)) throw bad('BAD_PRICE', 'Enter a valid price.');
  if (price > mrp) throw bad('PRICE_ABOVE_MRP', 'Selling price cannot be more than MRP.');
  await c.env.DB.prepare('UPDATE products SET stock = ?, price = ?, mrp = ?, is_active = ? WHERE id = ? AND shop_id = ?')
    .bind(stock, price, mrp, isActive, id, shop.id).run();
  const row = await c.env.DB.prepare(
    `SELECT p.*, b.name AS brand_name, b.category FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.id = ?`,
  ).bind(id).first<any>();
  return c.json({ product: mapProduct(row) });
});

app.post('/api/shop/brands', requireAuth, async (c) => {
  needRole(c, ['shop']);
  const b = await body(c);
  const name = cleanText(b.name, 60);
  const category = cleanText(b.category, 20) as Category;
  if (name.length < 2) throw bad('BAD_BRAND', 'Enter the brand name.');
  if (!CATEGORIES.some((x) => x.id === category)) throw bad('BAD_CATEGORY', 'Choose a valid category.');
  const existing = await c.env.DB.prepare('SELECT id, name, category, approved FROM brands WHERE lower(name) = lower(?)').bind(name).first<any>();
  if (existing) {
    const approved = Boolean(existing.approved);
    return c.json({ brand: { id: existing.id, name: existing.name, category: existing.category, approved }, pending: !approved });
  }
  const id = `brand-${crypto.randomUUID()}`;
  await c.env.DB.prepare('INSERT INTO brands (id, name, category, approved, created_at) VALUES (?, ?, ?, 0, ?)').bind(id, name, category, Date.now()).run();
  return c.json({ brand: { id, name, category, approved: false }, pending: true });
});

/* ------------------------------------------------------------------ */
/* Rider panel                                                          */
/* ------------------------------------------------------------------ */

app.get('/api/rider/overview', requireAuth, async (c) => {
  const user = needRole(c, ['rider']);
  const riderRow = await c.env.DB.prepare(
    `SELECT r.*, u.name, u.phone FROM riders r JOIN users u ON u.id = r.user_id WHERE r.user_id = ?`,
  ).bind(user.id).first<any>();
  const empty: RiderOverview = {
    pending: true, rider: null, available: [], activeOrders: [], completedToday: [],
    earnings: { todayDeliveries: 0, todayFees: 0, cashCollected: 0, upiCollected: 0, shopDue: 0, platformDue: 0, weekFees: 0 },
    serverNow: Date.now(),
  };
  if (!riderRow) return c.json(empty);
  const riderInfo = {
    id: riderRow.user_id, name: riderRow.name, phone: riderRow.phone, vehicleNo: riderRow.vehicle_no,
    vehicleType: riderRow.vehicle_type ?? null, photoUrl: riderRow.photo_url ?? null,
    dlPhotoUrl: riderRow.dl_photo_url ?? null,
    isOnline: Boolean(riderRow.is_online), status: riderRow.status as 'PENDING' | 'APPROVED' | 'BLOCKED',
    lat: riderRow.lat === null ? null : Number(riderRow.lat),
    lng: riderRow.lng === null ? null : Number(riderRow.lng),
    lastSeen: riderRow.last_seen === null ? null : Number(riderRow.last_seen),
  };
  if (riderRow.status !== 'APPROVED') return c.json({ ...empty, rider: riderInfo, pendingStatus: riderRow.status } satisfies RiderOverview);

  await expireStaleOrders(c.env);
  const riderPos = riderInfo.lat !== null && riderInfo.lng !== null ? { lat: riderInfo.lat, lng: riderInfo.lng } : DEFAULT_CENTER;

  const [availableRows, activeRows, doneRows] = await Promise.all([
    c.env.DB.prepare(
      `SELECT o.*, s.name AS shop_name, s.area AS shop_area, s.lat AS shop_lat, s.lng AS shop_lng,
              (SELECT COALESCE(SUM(qty), 0) FROM order_items WHERE order_id = o.id) AS items_count
       FROM orders o JOIN shops s ON s.id = o.shop_id
       WHERE o.status = 'PACKED' AND o.rider_id IS NULL AND s.status = 'APPROVED' ORDER BY o.packed_at ASC LIMIT 30`,
    ).all<any>(),
    loadOrderRows(c.env, `o.rider_id = ? AND o.status IN ('RIDER_ASSIGNED','PICKED_UP','ARRIVED')`, [user.id], 10),
    loadOrderRows(c.env, `o.rider_id = ? AND o.status = 'DELIVERED'`, [user.id], 80, 'o.delivered_at DESC'),
  ]);

  const available: RiderAvailableOrder[] = (availableRows.results ?? []).map((row: any) => {
    const shop = { lat: Number(row.shop_lat), lng: Number(row.shop_lng) };
    const drop = { lat: Number(row.drop_lat), lng: Number(row.drop_lng) };
    return {
      id: row.id,
      shopId: row.shop_id,
      shopName: row.shop_name,
      shopArea: row.shop_area,
      shopLat: shop.lat,
      shopLng: shop.lng,
      dropArea: row.drop_landmark || row.drop_text.split(',').slice(-1)[0]?.trim() || 'Customer area',
      itemsCount: Number(row.items_count),
      fee: Number(row.delivery_fee),
      total: Number(row.total),
      payMethod: row.pay_method,
      packedAt: Number(row.packed_at),
      distanceToShopKm: Math.round(haversineKm(riderPos, shop) * 10) / 10,
      dropDistanceKm: Math.round(haversineKm(shop, drop) * 10) / 10,
    };
  }).sort((a, b) => a.distanceToShopKm - b.distanceToShopKm);

  const viewer: Viewer = { id: user.id, role: 'rider' };
  const [activeOrders, completed] = await Promise.all([
    loadOrders(c.env, activeRows, viewer),
    loadOrders(c.env, doneRows, viewer),
  ]);

  const today = istNow().day;
  const dayStart = Date.parse(`${today}T00:00:00+05:30`);
  const dayEnd = dayStart + 24 * 60 * 60 * 1000;
  const weekStart = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const shopShareRate = 1 - SHOP_COMMISSION;
  // Display list only; money totals come from SQL over all delivered orders, not the 80-row list.
  const completedToday: Order[] = completed.filter((o) => istAt(o.deliveredAt ?? 0).day === today);
  const earn = await c.env.DB.prepare(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'DELIVERED' AND delivered_at >= ? AND delivered_at < ?) AS today_deliveries,
       COALESCE(SUM(total) FILTER (WHERE status = 'DELIVERED' AND pay_method = 'CASH' AND delivered_at >= ? AND delivered_at < ?), 0) AS cash_collected,
       COALESCE(SUM(total) FILTER (WHERE status = 'DELIVERED' AND pay_method = 'UPI' AND delivered_at >= ? AND delivered_at < ?), 0) AS upi_collected,
       COALESCE(SUM(FLOOR(items_total * ? + 0.5)) FILTER (WHERE status = 'DELIVERED' AND pay_method = 'CASH' AND delivered_at >= ? AND delivered_at < ?), 0) AS shop_due,
       COALESCE(SUM(total - FLOOR(items_total * ? + 0.5) - delivery_fee) FILTER (WHERE status = 'DELIVERED' AND pay_method = 'CASH' AND delivered_at >= ? AND delivered_at < ?), 0) AS platform_due,
       COUNT(*) FILTER (WHERE status = 'DELIVERED' AND delivered_at >= ?) AS week_deliveries
     FROM orders WHERE rider_id = ?`,
  ).bind(
    dayStart, dayEnd, dayStart, dayEnd, dayStart, dayEnd,
    shopShareRate, dayStart, dayEnd, shopShareRate, dayStart, dayEnd, weekStart, user.id,
  ).first<any>();
  const todayDeliveries = Number(earn?.today_deliveries ?? 0);
  const weekDeliveries = Number(earn?.week_deliveries ?? 0);

  const data: RiderOverview = {
    pending: false,
    rider: riderInfo,
    available,
    activeOrders,
    completedToday,
    earnings: {
      todayDeliveries,
      todayFees: todayDeliveries * DELIVERY_FEE,
      cashCollected: Number(earn?.cash_collected ?? 0),
      upiCollected: Number(earn?.upi_collected ?? 0),
      shopDue: Number(earn?.shop_due ?? 0),
      platformDue: Number(earn?.platform_due ?? 0),
      weekFees: weekDeliveries * DELIVERY_FEE,
    },
    serverNow: Date.now(),
  };
  return c.json(data);
});

app.patch('/api/rider/status', requireAuth, async (c) => {
  needRole(c, ['rider']);
  const rider = await c.env.DB.prepare('SELECT status FROM riders WHERE user_id = ?').bind(c.get('user').id).first<{ status: string }>();
  if (!rider) throw new HttpError(404, 'NO_RIDER', 'No rider profile is linked to this account.');
  if (rider.status !== 'APPROVED') throw new HttpError(403, 'NOT_APPROVED', 'Your rider account is not approved yet.');
  const b = await body(c);
  const isOnline = b.isOnline ? 1 : 0;
  if (!isOnline) {
    const active = await c.env.DB.prepare(
      `SELECT id FROM orders WHERE rider_id = ? AND status IN ('RIDER_ASSIGNED','PICKED_UP','ARRIVED') LIMIT 1`,
    ).bind(c.get('user').id).first<{ id: string }>();
    if (active) throw new HttpError(409, 'ACTIVE_ORDER', 'Finish your current delivery before going offline.');
  }
  await c.env.DB.prepare('UPDATE riders SET is_online = ? WHERE user_id = ?').bind(isOnline, c.get('user').id).run();
  return c.json({ isOnline: Boolean(isOnline) });
});

app.post('/api/rider/location', requireAuth, async (c) => {
  const user = needRole(c, ['rider']);
  const b = await body(c);
  if (!validCoord(b.lat, b.lng)) throw bad('BAD_COORDS', 'Location is not valid.');
  const res = await c.env.DB.prepare(
    `UPDATE riders SET lat = ?, lng = ?, last_seen = ? WHERE user_id = ? AND status = 'APPROVED' AND is_online = 1`,
  ).bind(Number(b.lat), Number(b.lng), Date.now(), user.id).run();
  return c.json({ ok: true, updated: Boolean(res.meta.changes) });
});

app.post('/api/rider/orders/:id/claim', requireAuth, async (c) => {
  const user = needRole(c, ['rider']);
  const rider = await c.env.DB.prepare('SELECT status, is_online FROM riders WHERE user_id = ?').bind(user.id).first<{ status: string; is_online: number }>();
  if (!rider || rider.status !== 'APPROVED') throw new HttpError(403, 'NOT_APPROVED', 'Your rider account is not approved.');
  if (!rider.is_online) throw new HttpError(409, 'OFFLINE', 'Go online before accepting an order.');
  const id = c.req.param('id');
  await expireStaleOrders(c.env);
  const active = await c.env.DB.prepare(
    `SELECT id FROM orders WHERE rider_id = ? AND status IN ('RIDER_ASSIGNED','PICKED_UP','ARRIVED') LIMIT 1`,
  ).bind(user.id).first<{ id: string }>();
  if (active) throw new HttpError(409, 'ACTIVE_ORDER', 'Finish your current delivery before accepting another order.');
  const res = await c.env.DB.prepare(
    `UPDATE orders SET rider_id = ?, status = 'RIDER_ASSIGNED', assigned_at = ?
     WHERE id = ? AND status = 'PACKED' AND rider_id IS NULL`,
  ).bind(user.id, Date.now(), id).run();
  if (!res.meta.changes) throw new HttpError(409, 'ALREADY_TAKEN', 'Another rider took this order, or it is no longer ready.');
  const order = await loadOrder(c.env, id, { id: user.id, role: 'rider' });
  return c.json({ order });
});

async function activeApprovedRider(c: Ctx) {
  const user = needRole(c, ['rider']);
  const rider = await c.env.DB.prepare('SELECT status FROM riders WHERE user_id = ?').bind(user.id).first<{ status: string }>();
  if (!rider || rider.status !== 'APPROVED') throw new HttpError(403, 'NOT_APPROVED', 'Your rider account is not approved.');
  return user;
}

app.post('/api/rider/orders/:id/pickup', requireAuth, async (c) => {
  const user = await activeApprovedRider(c);
  const id = c.req.param('id');
  const res = await c.env.DB.prepare(
    `UPDATE orders SET status = 'PICKED_UP', picked_at = ? WHERE id = ? AND rider_id = ? AND status = 'RIDER_ASSIGNED'`,
  ).bind(Date.now(), id, user.id).run();
  if (!res.meta.changes) throw new HttpError(409, 'NOT_ALLOWED', 'This order is not ready for pickup.');
  const order = await loadOrder(c.env, id, { id: user.id, role: 'rider' });
  return c.json({ order });
});

app.post('/api/rider/orders/:id/arrive', requireAuth, async (c) => {
  const user = await activeApprovedRider(c);
  const id = c.req.param('id');
  const res = await c.env.DB.prepare(
    `UPDATE orders SET status = 'ARRIVED', arrived_at = ? WHERE id = ? AND rider_id = ? AND status = 'PICKED_UP'`,
  ).bind(Date.now(), id, user.id).run();
  if (!res.meta.changes) throw new HttpError(409, 'NOT_ALLOWED', 'Start the trip before marking arrival.');
  const order = await loadOrder(c.env, id, { id: user.id, role: 'rider' });
  return c.json({ order });
});

app.post('/api/rider/orders/:id/fail', requireAuth, async (c) => {
  const user = await activeApprovedRider(c);
  const id = c.req.param('id');
  const b = await body(c);
  const reason = cleanText(b.reason, 160) || 'Delivery failed at doorstep';
  const res = await c.env.DB.prepare(
    `UPDATE orders SET status = 'DELIVERY_FAILED', fail_reason = ?
     WHERE id = ? AND rider_id = ? AND status IN ('PICKED_UP','ARRIVED')`,
  ).bind(reason, id, user.id).run();
  if (!res.meta.changes) throw new HttpError(409, 'NOT_ALLOWED', 'This order cannot be marked failed now.');
  return c.json({ ok: true });
});

app.post('/api/rider/orders/:id/complete', requireAuth, async (c) => {
  const user = await activeApprovedRider(c);
  const id = c.req.param('id');
  const b = await body(c);
  if (b.ageOk !== true) throw bad('CHECK_AGE', 'Check the customer ID and confirm they are 21+.');
  if (b.paid !== true) throw bad('COLLECT_PAYMENT', 'Confirm the payment before completing delivery.');
  const entered = cleanText(b.code, 8).replace(/\D/g, '');
  if (entered.length !== 4) throw bad('BAD_CODE', 'Enter the 4-digit delivery code.');

  const order = await c.env.DB.prepare('SELECT * FROM orders WHERE id = ? AND rider_id = ?').bind(id, user.id).first<any>();
  if (!order || order.status !== 'ARRIVED') throw new HttpError(409, 'NOT_ALLOWED', 'Mark arrival at the door first.');
  const codeRow = await c.env.DB.prepare('SELECT * FROM delivery_codes WHERE order_id = ?').bind(id).first<any>();
  if (!codeRow) throw new HttpError(409, 'NOT_ALLOWED', 'Delivery code is missing for this order.');
  const attempts = Number(codeRow.attempts);
  if (attempts >= MAX_CODE_ATTEMPTS) {
    throw new HttpError(423, 'LOCKED', 'Code is locked after 5 wrong attempts. Contact support for help.', { attemptsLeft: 0 });
  }
  if (codeRow.code !== entered) {
    // Atomic increment: parallel guesses each count, so the 5-attempt lock cannot be bypassed.
    await c.env.DB.prepare('UPDATE delivery_codes SET attempts = attempts + 1 WHERE order_id = ? AND attempts < ?').bind(id, MAX_CODE_ATTEMPTS).run();
    const after = await c.env.DB.prepare('SELECT attempts FROM delivery_codes WHERE order_id = ?').bind(id).first<{ attempts: number }>();
    const left = Math.max(0, MAX_CODE_ATTEMPTS - Number(after?.attempts ?? MAX_CODE_ATTEMPTS));
    throw new HttpError(400, 'WRONG_CODE', left > 0 ? `Wrong code. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Code locked after 5 wrong attempts. Contact support for help.', { attemptsLeft: left });
  }

  const now = Date.now();
  const cash = order.pay_method === 'CASH' ? Number(order.total) : 0;
  const done = await c.env.DB.batch([
    c.env.DB.prepare(
      `UPDATE orders SET status = 'DELIVERED', paid = 1, delivered_at = ? WHERE id = ? AND rider_id = ? AND status = 'ARRIVED'`,
    ).bind(now, id, user.id),
    c.env.DB.prepare('UPDATE delivery_codes SET attempts = 0 WHERE order_id = ?').bind(id),
    c.env.DB.prepare('UPDATE ledger SET cash_collected = ?, settled = 0 WHERE order_id = ?').bind(cash, id),
  ]);
  if (!done[0]?.meta.changes) throw new HttpError(409, 'NOT_ALLOWED', 'This order is no longer waiting for delivery completion.');
  const updated = await loadOrder(c.env, id, { id: user.id, role: 'rider' });
  return c.json({ ok: true, order: updated });
});

/* ------------------------------------------------------------------ */
/* Admin panel                                                          */
/* ------------------------------------------------------------------ */

app.get('/api/admin/overview', requireAuth, async (c) => {
  needRole(c, ['admin']);
  await expireStaleOrders(c.env);
  const orderStatsPromise = c.env.DB.prepare(
    `SELECT COUNT(*) AS total_orders,
       COUNT(*) FILTER (WHERE status = 'DELIVERED') AS delivered_orders,
       COALESCE(SUM(total) FILTER (WHERE status = 'DELIVERED'), 0) AS gmv,
       COUNT(*) FILTER (WHERE status IN ('PLACED','ACCEPTED','PACKED','RIDER_ASSIGNED','PICKED_UP','ARRIVED')) AS active_orders
     FROM orders`,
  ).first<any>();
  const [shopRows, riderRows, brandRows, userRows, orderRows, reportRows, rules, orderStats] = await Promise.all([
    c.env.DB.prepare(
      `SELECT s.*, u.name AS owner_name, u.phone AS owner_phone FROM shops s JOIN users u ON u.id = s.owner_id
       ORDER BY CASE s.status WHEN 'PENDING' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END, s.created_at DESC`,
    ).all<any>(),
    c.env.DB.prepare(
      `SELECT r.*, u.name, u.phone,
         (SELECT COUNT(*) FROM orders o WHERE o.rider_id = r.user_id AND o.status = 'DELIVERED') AS deliveries
       FROM riders r JOIN users u ON u.id = r.user_id
       ORDER BY CASE r.status WHEN 'PENDING' THEN 0 WHEN 'APPROVED' THEN 1 ELSE 2 END, r.created_at DESC`,
    ).all<any>(),
    c.env.DB.prepare('SELECT id, name, category, approved FROM brands ORDER BY approved ASC, name ASC').all<any>(),
    c.env.DB.prepare('SELECT id, name, phone, role, blocked, created_at FROM users ORDER BY created_at ASC').all<any>(),
    loadOrderRows(c.env, '1 = 1', [], 120),
    c.env.DB.prepare(
      `SELECT p.*, u.name AS customer_name FROM problem_reports p JOIN users u ON u.id = p.user_id
       ORDER BY p.created_at DESC LIMIT 50`,
    ).all<any>(),
    readRules(c.env, 'AP'),
    orderStatsPromise,
  ]);

  const orders = await loadOrders(c.env, orderRows, { id: c.get('user').id, role: 'admin' });
  const stats = {
    totalOrders: Number(orderStats?.total_orders ?? 0),
    deliveredOrders: Number(orderStats?.delivered_orders ?? 0),
    gmv: Number(orderStats?.gmv ?? 0),
    activeOrders: Number(orderStats?.active_orders ?? 0),
    pendingShops: (shopRows.results ?? []).filter((s: any) => s.status === 'PENDING').length,
    pendingRiders: (riderRows.results ?? []).filter((r: any) => r.status === 'PENDING').length,
    pendingBrands: (brandRows.results ?? []).filter((b: any) => !b.approved).length,
    customers: (userRows.results ?? []).filter((u: any) => u.role === 'customer').length,
  };

  const shops: AdminOverview['shops'] = (shopRows.results ?? []).map((s: any) => ({
    id: s.id, ownerId: s.owner_id, name: s.name, area: s.area, address: s.address, licenceNo: s.licence_no,
    phone: s.phone ?? undefined, photoUrl: s.photo_url ?? null, licencePhotoUrl: s.licence_photo_url ?? null,
    rating: Number(s.rating), prepMins: Number(s.prep_mins), isOpen: Boolean(s.is_open),
    status: s.status, lat: Number(s.lat), lng: Number(s.lng), color: s.color, distanceKm: 0, etaMins: 0, products: [],
    ownerName: s.owner_name, ownerPhone: s.owner_phone,
  }));

  const riders: AdminOverview['riders'] = (riderRows.results ?? []).map((r: any) => ({
    userId: r.user_id, name: r.name, phone: r.phone, vehicleNo: r.vehicle_no, dlNo: r.dl_no,
    photoUrl: r.photo_url ?? null, dlPhotoUrl: r.dl_photo_url ?? null, isOnline: Boolean(r.is_online), status: r.status,
    lat: r.lat === null ? null : Number(r.lat), lng: r.lng === null ? null : Number(r.lng),
    lastSeen: r.last_seen === null ? null : Number(r.last_seen), deliveries: Number(r.deliveries),
  }));

  const brands: AdminOverview['brands'] = (brandRows.results ?? []).map((b: any) => ({
    id: b.id, name: b.name, category: b.category as Category, approved: Boolean(b.approved),
  }));

  const data: AdminOverview = {
    stats, shops, riders, brands,
    users: (userRows.results ?? []).map((u: any) => ({
      id: u.id, name: u.name, phone: u.phone, role: u.role as Role, blocked: Boolean(u.blocked), createdAt: Number(u.created_at),
    })),
    orders,
    reports: (reportRows.results ?? []).map((r: any) => ({
      id: r.id, orderId: r.order_id, category: r.category, note: r.note, createdAt: Number(r.created_at),
      customerName: r.customer_name, status: r.status,
    })),
    rules,
    serverNow: Date.now(),
  };
  return c.json(data);
});

app.post('/api/admin/approve', requireAuth, async (c) => {
  needRole(c, ['admin']);
  const b = await body(c);
  const kind = cleanText(b.kind, 12);
  const id = cleanText(b.id, 100);
  const status = cleanText(b.status, 12);
  if (!['shop', 'rider', 'brand'].includes(kind)) throw bad('BAD_KIND', 'Unknown approval type.');
  if (!['APPROVED', 'BLOCKED', 'PENDING'].includes(status)) throw bad('BAD_STATUS', 'Unknown approval status.');
  if (kind === 'shop') {
    const res = await c.env.DB.prepare('UPDATE shops SET status = ? WHERE id = ?').bind(status, id).run();
    if (!res.meta.changes) throw new HttpError(404, 'NOT_FOUND', 'Shop not found.');
  } else if (kind === 'rider') {
    const res = status === 'BLOCKED'
      ? await c.env.DB.prepare(`UPDATE riders SET status = 'BLOCKED', is_online = 0 WHERE user_id = ?`).bind(id).run()
      : await c.env.DB.prepare('UPDATE riders SET status = ? WHERE user_id = ?').bind(status, id).run();
    if (!res.meta.changes) throw new HttpError(404, 'NOT_FOUND', 'Rider not found.');
  } else {
    const approved = status === 'APPROVED' ? 1 : 0;
    const res = await c.env.DB.prepare('UPDATE brands SET approved = ? WHERE id = ?').bind(approved, id).run();
    if (!res.meta.changes) throw new HttpError(404, 'NOT_FOUND', 'Brand not found.');
  }
  return c.json({ ok: true });
});

app.patch('/api/admin/rules', requireAuth, async (c) => {
  needRole(c, ['admin']);
  const b = await body(c);
  const minAge = Number(b.minAge);
  const maxSpirit = Number(b.maxSpirit);
  const maxBeer = Number(b.maxBeer);
  const openTime = cleanText(b.openTime, 5);
  const closeTime = cleanText(b.closeTime, 5);
  const deliveryEnabled = b.deliveryEnabled ? 1 : 0;
  if (!Number.isInteger(minAge) || minAge < 21 || minAge > 30) throw bad('BAD_RULE', 'Minimum age must be between 21 and 30.');
  if (!Number.isInteger(maxSpirit) || maxSpirit < 1 || maxSpirit > 12) throw bad('BAD_RULE', 'Spirit limit must be between 1 and 12.');
  if (!Number.isInteger(maxBeer) || maxBeer < 1 || maxBeer > 24) throw bad('BAD_RULE', 'Beer limit must be between 1 and 24.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(openTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(closeTime)) {
    throw bad('BAD_RULE', 'Enter valid sale hours in HH:MM format.');
  }
  await c.env.DB.prepare(
    `INSERT INTO state_rules
       (state_code, state_name, min_age, delivery_enabled, open_time, close_time, max_spirit, max_beer)
     VALUES ('AP', 'Andhra Pradesh / Telangana', ?, ?, ?, ?, ?, ?)
     ON CONFLICT (state_code) DO UPDATE SET
       min_age = excluded.min_age,
       delivery_enabled = excluded.delivery_enabled,
       open_time = excluded.open_time,
       close_time = excluded.close_time,
       max_spirit = excluded.max_spirit,
       max_beer = excluded.max_beer`,
  ).bind(minAge, deliveryEnabled, openTime, closeTime, maxSpirit, maxBeer).run();
  return c.json({ rules: await readRules(c.env, 'AP') });
});

app.post('/api/admin/dry-days', requireAuth, async (c) => {
  needRole(c, ['admin']);
  const b = await body(c);
  const day = cleanText(b.day, 10);
  if (!validDay(day)) throw bad('BAD_DAY', 'Choose a valid date.');
  await c.env.DB.prepare('INSERT INTO dry_days (state_code, day) VALUES (?, ?) ON CONFLICT (state_code, day) DO NOTHING').bind('AP', day).run();
  return c.json({ rules: await readRules(c.env, 'AP') });
});

app.delete('/api/admin/dry-days/:day', requireAuth, async (c) => {
  needRole(c, ['admin']);
  const day = c.req.param('day');
  if (!validDay(day)) throw bad('BAD_DAY', 'Choose a valid date.');
  await c.env.DB.prepare('DELETE FROM dry_days WHERE state_code = ? AND day = ?').bind('AP', day).run();
  return c.json({ rules: await readRules(c.env, 'AP') });
});

app.patch('/api/admin/users/:id/block', requireAuth, async (c) => {
  const admin = needRole(c, ['admin']);
  const id = c.req.param('id');
  if (id === admin.id) throw bad('NOT_ALLOWED', 'You cannot block your own admin account.');
  const user = await c.env.DB.prepare('SELECT id, role, email, google_sub FROM users WHERE id = ?').bind(id)
    .first<{ id: string; role: string; email: string | null; google_sub: string | null }>();
  if (!user) throw new HttpError(404, 'NOT_FOUND', 'User not found.');
  if (user.role === 'admin') throw bad('NOT_ALLOWED', 'Admin accounts cannot be blocked from here.');
  const b = await body(c);
  const blocked = b.blocked ? 1 : 0;
  // Block the whole person: every role account with the same email or Google account.
  const targets = new Set<string>([id]);
  if (user.email) {
    const rows = await c.env.DB.prepare("SELECT id FROM users WHERE lower(email) = lower(?) AND role <> 'admin'").bind(user.email).all<{ id: string }>();
    for (const r of rows.results ?? []) targets.add(r.id);
  }
  if (user.google_sub) {
    const rows = await c.env.DB.prepare("SELECT id FROM users WHERE google_sub = ? AND role <> 'admin'").bind(user.google_sub).all<{ id: string }>();
    for (const r of rows.results ?? []) targets.add(r.id);
  }
  targets.delete(admin.id);
  const targetIds = Array.from(targets);
  const placeholders = targetIds.map(() => '?').join(',');
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE users SET blocked = ? WHERE id IN (${placeholders})`).bind(blocked, ...targetIds),
    c.env.DB.prepare(`DELETE FROM sessions WHERE user_id IN (${placeholders})`).bind(...targetIds),
  ]);
  return c.json({ ok: true });
});

app.post('/api/admin/orders/:id/cancel', requireAuth, async (c) => {
  needRole(c, ['admin']);
  const id = c.req.param('id');
  const b = await body(c).catch(() => ({} as any));
  const reason = cleanText(b.reason, 160) || 'Cancelled by admin';
  const res = await c.env.DB.prepare(
    `UPDATE orders SET status = 'CANCELLED', cancel_reason = ?
     WHERE id = ? AND status IN ('PLACED','ACCEPTED','PACKED','RIDER_ASSIGNED','PICKED_UP','ARRIVED','DELIVERY_FAILED')`,
  ).bind(reason, id).run();
  if (!res.meta.changes) throw new HttpError(409, 'NOT_ALLOWED', 'This order cannot be cancelled now.');
  return c.json({ ok: true });
});

app.post('/api/admin/orders/:id/settle', requireAuth, async (c) => {
  needRole(c, ['admin']);
  const id = c.req.param('id');
  const b = await body(c).catch(() => ({} as any));
  const settled = b.settled === false ? 0 : 1;
  const order = await c.env.DB.prepare('SELECT id, status FROM orders WHERE id = ?').bind(id).first<{ id: string; status: string }>();
  if (!order) throw new HttpError(404, 'NOT_FOUND', 'Order not found.');
  if (order.status !== 'DELIVERED') throw new HttpError(409, 'NOT_ALLOWED', 'Only delivered orders can be settled.');
  const res = await c.env.DB.prepare('UPDATE ledger SET settled = ? WHERE order_id = ?').bind(settled, id).run();
  if (!res.meta.changes) throw new HttpError(404, 'NOT_FOUND', 'Settlement record not found for this order.');
  return c.json({ ok: true, settled: Boolean(settled) });
});

app.post('/api/admin/reports/:id/resolve', requireAuth, async (c) => {
  needRole(c, ['admin']);
  const id = c.req.param('id');
  const b = await body(c).catch(() => ({} as any));
  const resolved = b.resolved === false ? 0 : 1;
  const res = await c.env.DB.prepare('UPDATE problem_reports SET status = ? WHERE id = ?').bind(resolved ? 'RESOLVED' : 'OPEN', id).run();
  if (!res.meta.changes) throw new HttpError(404, 'NOT_FOUND', 'Report not found.');
  return c.json({ ok: true, status: resolved ? 'RESOLVED' : 'OPEN' });
});

app.all('/api/*', (c) => c.json({ error: 'NOT_FOUND', message: 'API route not found.' }, 404));

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
