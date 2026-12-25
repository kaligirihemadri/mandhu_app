import { TERMS_VERSION, type Category } from '../shared/types';
import { hashPassword, randomSalt } from './auth';
import type { SqlDb, SqlPrepared } from './sql';

type Env = {
  DB: SqlDb;
  DEMO_SEED?: string;
  ADMIN_PHONE?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_NAME?: string;
};

/*
 * PostgreSQL schema (Supabase Postgres). The worker creates it on the first request.
 * Row Level Security is ON for every table with no browser-facing policies, so the
 * public anon/authenticated Supabase keys cannot read or write these tables directly.
 * Only the server (table owner / service connection) can access the data.
 */
const TABLES = [
  'users', 'sessions', 'state_rules', 'dry_days', 'shops', 'riders', 'oauth_pending',
  'brands', 'products', 'addresses', 'orders', 'order_items', 'delivery_codes', 'ledger',
  'problem_reports',
];

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','shop','rider','admin')),
    dob TEXT, state_code TEXT NOT NULL DEFAULT 'AP',
    password_salt TEXT NOT NULL, password_hash TEXT NOT NULL,
    google_sub TEXT, email TEXT, picture TEXT,
    terms_accepted_at BIGINT, terms_version TEXT, age_confirmed INTEGER NOT NULL DEFAULT 0,
    blocked INTEGER NOT NULL DEFAULT 0, created_at BIGINT NOT NULL
  )`,
  `ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version TEXT`,
  // One Google account, email and mobile number can be used once per role (customer, shop, rider).
  `ALTER TABLE users DROP CONSTRAINT IF EXISTS users_phone_key`,
  `DROP INDEX IF EXISTS idx_users_google_sub`,
  `DROP INDEX IF EXISTS idx_users_email`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_role_phone ON users(role, phone)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_role_google_sub ON users(role, google_sub) WHERE google_sub IS NOT NULL`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_role_email ON users(role, lower(email)) WHERE email IS NOT NULL`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at BIGINT NOT NULL, created_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS state_rules (
    state_code TEXT PRIMARY KEY, state_name TEXT NOT NULL, min_age INTEGER NOT NULL DEFAULT 21,
    delivery_enabled INTEGER NOT NULL DEFAULT 1, open_time TEXT NOT NULL DEFAULT '00:00',
    close_time TEXT NOT NULL DEFAULT '23:59', max_spirit INTEGER NOT NULL DEFAULT 3,
    max_beer INTEGER NOT NULL DEFAULT 6
  )`,
  `CREATE TABLE IF NOT EXISTS dry_days (
    state_code TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY(state_code, day)
  )`,
  `CREATE TABLE IF NOT EXISTS shops (
    id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL,
    area TEXT NOT NULL, address TEXT NOT NULL, licence_no TEXT NOT NULL, phone TEXT, photo_url TEXT, licence_photo_url TEXT,
    state_code TEXT NOT NULL DEFAULT 'AP', lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL,
    is_open INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'PENDING'
      CHECK(status IN ('PENDING','APPROVED','BLOCKED')),
    rating DOUBLE PRECISION NOT NULL DEFAULT 4.6, prep_mins INTEGER NOT NULL DEFAULT 12,
    color TEXT NOT NULL DEFAULT '#5B2A86', created_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS riders (
    user_id TEXT PRIMARY KEY REFERENCES users(id), vehicle_no TEXT NOT NULL, dl_no TEXT NOT NULL,
    vehicle_type TEXT, photo_url TEXT, dl_photo_url TEXT,
    is_online INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'PENDING'
      CHECK(status IN ('PENDING','APPROVED','BLOCKED')),
    lat DOUBLE PRECISION, lng DOUBLE PRECISION, last_seen BIGINT, created_at BIGINT NOT NULL
  )`,
  `ALTER TABLE riders ADD COLUMN IF NOT EXISTS dl_photo_url TEXT`,
  `CREATE TABLE IF NOT EXISTS oauth_pending (
    token_hash TEXT PRIMARY KEY, google_sub TEXT NOT NULL, email TEXT NOT NULL,
    name TEXT NOT NULL, picture TEXT, role TEXT, expires_at BIGINT NOT NULL, created_at BIGINT NOT NULL
  )`,
  `ALTER TABLE oauth_pending ADD COLUMN IF NOT EXISTS role TEXT`,
  `CREATE TABLE IF NOT EXISTS brands (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL,
    approved INTEGER NOT NULL DEFAULT 1, created_at BIGINT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_brands_name ON brands (lower(name))`,
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    brand_id TEXT NOT NULL REFERENCES brands(id), size_ml INTEGER NOT NULL,
    mrp DOUBLE PRECISION NOT NULL, price DOUBLE PRECISION NOT NULL, stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
    is_active INTEGER NOT NULL DEFAULT 1,
    CHECK(price > 0), CHECK(price <= mrp), UNIQUE(shop_id, brand_id, size_ml)
  )`,
  `CREATE TABLE IF NOT EXISTS addresses (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label TEXT NOT NULL, line TEXT NOT NULL, landmark TEXT NOT NULL DEFAULT '',
    lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL, is_default INTEGER NOT NULL DEFAULT 0,
    created_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, customer_id TEXT NOT NULL REFERENCES users(id),
    shop_id TEXT NOT NULL REFERENCES shops(id), rider_id TEXT REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'PLACED',
    drop_text TEXT NOT NULL, drop_landmark TEXT NOT NULL DEFAULT '',
    drop_lat DOUBLE PRECISION NOT NULL, drop_lng DOUBLE PRECISION NOT NULL, drop_phone TEXT NOT NULL,
    items_total DOUBLE PRECISION NOT NULL DEFAULT 0, delivery_fee DOUBLE PRECISION NOT NULL DEFAULT 40,
    platform_fee DOUBLE PRECISION NOT NULL DEFAULT 10, total DOUBLE PRECISION NOT NULL DEFAULT 0,
    pay_method TEXT NOT NULL CHECK(pay_method IN ('CASH','UPI')),
    paid INTEGER NOT NULL DEFAULT 0, idempotency_key TEXT,
    reject_reason TEXT, cancel_reason TEXT, fail_reason TEXT,
    created_at BIGINT NOT NULL, accepted_at BIGINT, packed_at BIGINT,
    assigned_at BIGINT, picked_at BIGINT, arrived_at BIGINT, delivered_at BIGINT
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idem ON orders(customer_id, idempotency_key) WHERE idempotency_key IS NOT NULL`,
  `CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_shop ON orders(shop_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_rider ON orders(rider_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS order_items (
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, product_id TEXT NOT NULL,
    brand_name TEXT NOT NULL, category TEXT NOT NULL, size_ml INTEGER NOT NULL,
    qty INTEGER NOT NULL CHECK(qty > 0), unit_price DOUBLE PRECISION NOT NULL,
    PRIMARY KEY(order_id, product_id)
  )`,
  `CREATE TABLE IF NOT EXISTS delivery_codes (
    order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
    customer_id TEXT NOT NULL, code TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE TABLE IF NOT EXISTS ledger (
    order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
    shop_share DOUBLE PRECISION NOT NULL DEFAULT 0, rider_share DOUBLE PRECISION NOT NULL DEFAULT 0,
    platform_share DOUBLE PRECISION NOT NULL DEFAULT 0, cash_collected DOUBLE PRECISION NOT NULL DEFAULT 0,
    settled INTEGER NOT NULL DEFAULT 0, created_at BIGINT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS problem_reports (
    id TEXT PRIMARY KEY, order_id TEXT NOT NULL, user_id TEXT NOT NULL,
    category TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'OPEN', created_at BIGINT NOT NULL
  )`,
  `CREATE OR REPLACE FUNCTION trg_restock_fn() RETURNS trigger AS $$
   BEGIN
     UPDATE products
       SET stock = stock + COALESCE((
         SELECT SUM(qty) FROM order_items WHERE order_id = NEW.id AND product_id = products.id
       ), 0)
       WHERE id IN (SELECT product_id FROM order_items WHERE order_id = NEW.id);
     UPDATE ledger SET shop_share = 0, rider_share = 0, platform_share = 0, cash_collected = 0
       WHERE order_id = NEW.id;
     RETURN NEW;
   END;
   $$ LANGUAGE plpgsql`,
  `CREATE OR REPLACE TRIGGER trg_restock
   AFTER UPDATE OF status ON orders
   FOR EACH ROW
   WHEN (NEW.status IN ('REJECTED','CANCELLED','RETURNED')
     AND OLD.status NOT IN ('REJECTED','CANCELLED','RETURNED','DELIVERED'))
   EXECUTE FUNCTION trg_restock_fn()`,
  ...TABLES.map((table) => `ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`),
  // Users who accepted the current rules before terms_version existed keep access.
  `UPDATE users SET terms_version = '${TERMS_VERSION}' WHERE terms_version IS NULL AND terms_accepted_at IS NOT NULL`,
];

export const SHOP_COLORS = ['#5B2A86', '#0F766E', '#B45309', '#9F1239', '#1D4ED8', '#7C3AED'];

const USERS: {
  id: string; name: string; phone: string; role: string; dob?: string; blocked?: number;
}[] = [
  { id: 'u-cust', name: 'Arjun Rao', phone: '9000000001', role: 'customer', dob: '1996-05-12' },
  { id: 'u-shop1', name: 'Ramesh Gupta', phone: '9000000002', role: 'shop' },
  { id: 'u-shop2', name: 'Lakshmi Devi', phone: '9000000003', role: 'shop' },
  { id: 'u-rider1', name: 'Suresh Kumar', phone: '9000000004', role: 'rider' },
  { id: 'u-rider2', name: 'Vikram Reddy', phone: '9000000005', role: 'rider' },
  { id: 'u-shop3', name: 'Kiran Yadav', phone: '9000000006', role: 'shop' },
  { id: 'u-rider3', name: 'Mahesh Babu', phone: '9000000007', role: 'rider' },
  { id: 'u-shop4', name: 'Srinivas Rao', phone: '9000000008', role: 'shop' },
  { id: 'u-admin', name: 'Demo Admin', phone: '9000000009', role: 'admin' },
  { id: 'u-cust2', name: 'Priya Sharma', phone: '9000000010', role: 'customer', dob: '1994-11-03' },
];

const SHOPS = [
  {
    id: 's-madhapur', owner: 'u-shop1', name: 'Madhapur Wine Cellar', area: 'Madhapur',
    address: 'Plot 24, Ayyappa Society, Madhapur, Hyderabad 500081', licence: 'TS-EXC-2026-1042',
    phone: '9000000002', lat: 17.4436, lng: 78.385, open: 1, status: 'APPROVED',
    rating: 4.8, prep: 10, color: '#5B2A86',
  },
  {
    id: 's-gachibowli', owner: 'u-shop2', name: 'Gachibowli Beverages', area: 'Gachibowli',
    address: 'Shop 7, Indira Nagar, Gachibowli, Hyderabad 500032', licence: 'TS-EXC-2026-1188',
    phone: '9000000003', lat: 17.4401, lng: 78.3489, open: 1, status: 'APPROVED',
    rating: 4.6, prep: 14, color: '#0F766E',
  },
  {
    id: 's-jubilee', owner: 'u-shop4', name: 'Jubilee Hills Wines', area: 'Jubilee Hills',
    address: 'Road No. 36, Jubilee Hills, Hyderabad 500033', licence: 'TS-EXC-2026-1265',
    phone: '9000000008', lat: 17.4319, lng: 78.4073, open: 1, status: 'APPROVED',
    rating: 4.7, prep: 12, color: '#B45309',
  },
  {
    id: 's-kukatpally', owner: 'u-shop3', name: 'Kukatpally Wines', area: 'Kukatpally',
    address: 'Near Metro Pillar 18, Kukatpally, Hyderabad 500072', licence: 'TS-EXC-2026-1401',
    phone: '9000000006', lat: 17.4948, lng: 78.3996, open: 0, status: 'PENDING',
    rating: 4.4, prep: 12, color: '#1D4ED8',
  },
];

const RIDERS = [
  { userId: 'u-rider1', vehicle: 'TS09 AB 1234', dl: 'DL-TS-2026-88213', online: 1, status: 'APPROVED', lat: 17.4436, lng: 78.385 },
  { userId: 'u-rider2', vehicle: 'TS08 CD 5678', dl: 'DL-TS-2026-77104', online: 0, status: 'APPROVED', lat: 17.4401, lng: 78.3489 },
  { userId: 'u-rider3', vehicle: 'TS07 EF 9012', dl: 'DL-TS-2026-99317', online: 0, status: 'PENDING', lat: null, lng: null },
];

const BRANDS: [string, string, Category, number][] = [
  ['b-royal-stag', 'Royal Stag', 'whisky', 1],
  ['b-imperial-blue', 'Imperial Blue', 'whisky', 1],
  ['b-mcdowell-whisky', "McDowell's No.1", 'whisky', 1],
  ['b-blenders', 'Blenders Pride', 'whisky', 1],
  ['b-royal-challenge', 'Royal Challenge', 'whisky', 1],
  ['b-old-monk', 'Old Monk', 'rum', 1],
  ['b-mcdowell-rum', "McDowell's No.1 Celebration", 'rum', 1],
  ['b-magic-moments', 'Magic Moments', 'vodka', 1],
  ['b-smirnoff', 'Smirnoff', 'vodka', 1],
  ['b-absolut', 'Absolut', 'vodka', 1],
  ['b-mansion-house', 'Mansion House', 'brandy', 1],
  ['b-morpheus', 'Morpheus', 'brandy', 1],
  ['b-mcdowell-brandy', "McDowell's No.1 Brandy", 'brandy', 1],
  ['b-greater-than', 'Greater Than', 'gin', 1],
  ['b-bombay-sapphire', 'Bombay Sapphire', 'gin', 1],
  ['b-sula', 'Sula', 'wine', 1],
  ['b-fratelli', 'Fratelli', 'wine', 1],
  ['b-grover-zampa', 'Grover Zampa', 'wine', 1],
  ['b-kingfisher', 'Kingfisher', 'beer', 1],
  ['b-budweiser', 'Budweiser', 'beer', 1],
  ['b-tuborg', 'Tuborg', 'beer', 1],
  ['b-carlsberg', 'Carlsberg', 'beer', 1],
  ['b-haywards', 'Haywards 5000', 'beer', 1],
  ['b-amrut', 'Amrut Fusion', 'whisky', 0],
];

// [shopId, brandId, sizeMl, mrp, price, stock]
const PRODUCTS: [string, string, number, number, number, number][] = [
  ['s-madhapur', 'b-royal-stag', 750, 950, 890, 18],
  ['s-madhapur', 'b-royal-stag', 375, 480, 450, 22],
  ['s-madhapur', 'b-royal-stag', 180, 250, 235, 30],
  ['s-madhapur', 'b-blenders', 750, 1200, 1090, 9],
  ['s-madhapur', 'b-mcdowell-whisky', 750, 1000, 920, 14],
  ['s-madhapur', 'b-mcdowell-whisky', 375, 490, 460, 20],
  ['s-madhapur', 'b-old-monk', 750, 680, 620, 16],
  ['s-madhapur', 'b-old-monk', 375, 340, 315, 12],
  ['s-madhapur', 'b-magic-moments', 750, 1050, 960, 11],
  ['s-madhapur', 'b-absolut', 750, 1950, 1780, 6],
  ['s-madhapur', 'b-mansion-house', 750, 780, 720, 13],
  ['s-madhapur', 'b-greater-than', 750, 1100, 995, 8],
  ['s-madhapur', 'b-sula', 750, 850, 780, 10],
  ['s-madhapur', 'b-kingfisher', 650, 170, 160, 24],
  ['s-madhapur', 'b-budweiser', 650, 190, 180, 18],
  ['s-madhapur', 'b-tuborg', 650, 180, 165, 3],

  ['s-gachibowli', 'b-imperial-blue', 750, 980, 900, 15],
  ['s-gachibowli', 'b-imperial-blue', 375, 490, 455, 18],
  ['s-gachibowli', 'b-royal-challenge', 750, 1050, 960, 10],
  ['s-gachibowli', 'b-mcdowell-rum', 750, 1050, 980, 13],
  ['s-gachibowli', 'b-smirnoff', 750, 1300, 1180, 9],
  ['s-gachibowli', 'b-morpheus', 750, 700, 640, 11],
  ['s-gachibowli', 'b-bombay-sapphire', 750, 1950, 1790, 4],
  ['s-gachibowli', 'b-sula', 750, 860, 790, 8],
  ['s-gachibowli', 'b-grover-zampa', 750, 900, 820, 7],
  ['s-gachibowli', 'b-carlsberg', 650, 180, 168, 20],
  ['s-gachibowli', 'b-haywards', 650, 160, 148, 26],
  ['s-gachibowli', 'b-kingfisher', 650, 170, 158, 0],

  ['s-jubilee', 'b-royal-stag', 750, 950, 895, 12],
  ['s-jubilee', 'b-royal-stag', 375, 480, 455, 15],
  ['s-jubilee', 'b-old-monk', 750, 680, 630, 9],
  ['s-jubilee', 'b-mcdowell-brandy', 750, 820, 760, 11],
  ['s-jubilee', 'b-magic-moments', 750, 1050, 970, 8],
  ['s-jubilee', 'b-sula', 750, 850, 790, 6],
  ['s-jubilee', 'b-budweiser', 650, 190, 182, 14],
  ['s-jubilee', 'b-kingfisher', 650, 170, 162, 19],
  ['s-jubilee', 'b-fratelli', 750, 950, 870, 5],
];

let ready: Promise<void> | null = null;

export function ensureDb(env: Env): Promise<void> {
  if (!ready) {
    ready = init(env).catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

async function init(env: Env) {
  // The advisory lock stops two cold server instances from creating tables at the same moment.
  await env.DB.batch([
    env.DB.prepare('SELECT pg_advisory_xact_lock(727271)'),
    ...SCHEMA.map((sql) => env.DB.prepare(sql)),
    env.DB.prepare(
      `INSERT INTO state_rules
       (state_code, state_name, min_age, delivery_enabled, open_time, close_time, max_spirit, max_beer)
       VALUES ('AP', 'Andhra Pradesh / Telangana', 21, 1, '00:00', '23:59', 3, 6)
       ON CONFLICT (state_code) DO NOTHING`,
    ),
  ]);
  // Remove expired login sessions and Google signup tokens.
  const expiredAt = Date.now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(expiredAt),
    env.DB.prepare('DELETE FROM oauth_pending WHERE expires_at < ?').bind(expiredAt),
  ]);
  await ensureAdmin(env);
  if (env.DEMO_SEED !== '1') {
    // Close the old demo accounts on any database that was seeded earlier with the public demo password.
    await env.DB.prepare(
      `UPDATE users SET blocked = 1 WHERE id IN ('u-admin','u-cust','u-cust2','u-shop1','u-shop2','u-shop3','u-shop4','u-rider1','u-rider2','u-rider3')`,
    ).run();
    await env.DB.prepare(
      `DELETE FROM sessions WHERE user_id IN ('u-admin','u-cust','u-cust2','u-shop1','u-shop2','u-shop3','u-shop4','u-rider1','u-rider2','u-rider3')`,
    ).run();
  }
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number | string }>();
  if (Number(row?.n ?? 0) > 0) return;
  // Demo users (including a known admin password) are only created when DEMO_SEED=1.
  // A real database starts empty so no demo account can be used on the live site.
  if (env.DEMO_SEED !== '1') return;
  await seed(env);
}

/* Creates the first admin account from ADMIN_PHONE + ADMIN_PASSWORD (password at least 8 chars). */
async function ensureAdmin(env: Env) {
  const phone = (env.ADMIN_PHONE ?? '').trim();
  const password = env.ADMIN_PASSWORD ?? '';
  const name = (env.ADMIN_NAME ?? 'Admin').trim().slice(0, 60) || 'Admin';
  if (!/^[6-9]\d{9}$/.test(phone) || password.length < 8) return;
  const existing = await env.DB.prepare('SELECT id FROM users WHERE phone = ?').bind(phone).first();
  if (existing) return;
  const salt = randomSalt();
  const hash = await hashPassword(password, salt);
  const now = Date.now();
  await env.DB.prepare(
    `INSERT INTO users (id, name, phone, role, dob, state_code, password_salt, password_hash,
       terms_accepted_at, age_confirmed, blocked, created_at)
     VALUES (?, ?, ?, 'admin', NULL, 'AP', ?, ?, ?, 1, 0, ?)`,
  ).bind(`u-admin-${crypto.randomUUID()}`, name, phone, salt, hash, now, now).run();
}

async function seed(env: Env) {
  const now = Date.now();
  const statements: SqlPrepared[] = [];

  statements.push(
    env.DB.prepare(
      `INSERT INTO state_rules
       (state_code, state_name, min_age, delivery_enabled, open_time, close_time, max_spirit, max_beer)
       VALUES ('AP', 'Andhra Pradesh / Telangana', 21, 1, '00:00', '23:59', 3, 6)
       ON CONFLICT (state_code) DO NOTHING`,
    ),
  );

  for (const u of USERS) {
    const salt = randomSalt();
    const hash = await hashPassword('demo1234', salt);
    statements.push(
      env.DB.prepare(
        `INSERT INTO users
         (id, name, phone, role, dob, state_code, password_salt, password_hash, blocked, created_at)
         VALUES (?, ?, ?, ?, ?, 'AP', ?, ?, ?, ?)
         ON CONFLICT (id) DO NOTHING`,
      ).bind(u.id, u.name, u.phone, u.role, u.dob ?? null, salt, hash, u.blocked ?? 0, now),
    );
  }

  for (const s of SHOPS) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO shops
         (id, owner_id, name, area, address, licence_no, phone, state_code, lat, lng, is_open, status, rating, prep_mins, color, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'AP', ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO NOTHING`,
      ).bind(
        s.id, s.owner, s.name, s.area, s.address, s.licence, s.phone, s.lat, s.lng,
        s.open, s.status, s.rating, s.prep, s.color, now,
      ),
    );
  }

  for (const r of RIDERS) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO riders
         (user_id, vehicle_no, dl_no, is_online, status, lat, lng, last_seen, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (user_id) DO NOTHING`,
      ).bind(r.userId, r.vehicle, r.dl, r.online, r.status, r.lat, r.lng, r.online ? now : null, now),
    );
  }

  for (const [id, name, category, approved] of BRANDS) {
    statements.push(
      env.DB.prepare(
        'INSERT INTO brands (id, name, category, approved, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING',
      ).bind(id, name, category, approved, now),
    );
  }

  for (const [shopId, brandId, size, mrp, price, stock] of PRODUCTS) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO products (id, shop_id, brand_id, size_ml, mrp, price, stock, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)
         ON CONFLICT (id) DO NOTHING`,
      ).bind(`${shopId}-${brandId}-${size}`, shopId, brandId, size, mrp, price, stock),
    );
  }

  statements.push(
    env.DB.prepare(
      `INSERT INTO addresses (id, user_id, label, line, landmark, lat, lng, is_default, created_at)
       VALUES ('a-cust1', 'u-cust', 'Home', 'Flat 402, Lakeview Residency, Hitech City Road', 'Near Metro Pillar A-12', 17.4483, 78.3915, 1, ?)
       ON CONFLICT (id) DO NOTHING`,
    ).bind(now),
    env.DB.prepare(
      `INSERT INTO addresses (id, user_id, label, line, landmark, lat, lng, is_default, created_at)
       VALUES ('a-cust2', 'u-cust2', 'Home', 'Flat 12B, Cyber Heights, Kondapur', 'Opp. Botanical Garden', 17.4615, 78.3630, 1, ?)
       ON CONFLICT (id) DO NOTHING`,
    ).bind(now),
  );

  await env.DB.batch(statements);
}
