-- BottleRoute schema for Supabase Postgres.
-- The server creates this schema on first start. You can also paste this file
-- into Supabase -> SQL Editor and run it once.
-- RLS is ON for every table with no browser policies: the anon/authenticated keys
-- cannot read or write these tables. Only the server connection can access them.

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','shop','rider','admin')),
    dob TEXT, state_code TEXT NOT NULL DEFAULT 'AP',
    password_salt TEXT NOT NULL, password_hash TEXT NOT NULL,
    google_sub TEXT, email TEXT, picture TEXT,
    terms_accepted_at BIGINT, terms_version TEXT, age_confirmed INTEGER NOT NULL DEFAULT 0,
    blocked INTEGER NOT NULL DEFAULT 0, created_at BIGINT NOT NULL
  );

ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version TEXT;

UPDATE users SET terms_version = 'v1' WHERE terms_version IS NULL AND terms_accepted_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at BIGINT NOT NULL, created_at BIGINT NOT NULL
  );

CREATE TABLE IF NOT EXISTS state_rules (
    state_code TEXT PRIMARY KEY, state_name TEXT NOT NULL, min_age INTEGER NOT NULL DEFAULT 21,
    delivery_enabled INTEGER NOT NULL DEFAULT 1, open_time TEXT NOT NULL DEFAULT '00:00',
    close_time TEXT NOT NULL DEFAULT '23:59', max_spirit INTEGER NOT NULL DEFAULT 3,
    max_beer INTEGER NOT NULL DEFAULT 6
  );

CREATE TABLE IF NOT EXISTS dry_days (
    state_code TEXT NOT NULL, day TEXT NOT NULL, PRIMARY KEY(state_code, day)
  );

CREATE TABLE IF NOT EXISTS shops (
    id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL,
    area TEXT NOT NULL, address TEXT NOT NULL, licence_no TEXT NOT NULL, phone TEXT, photo_url TEXT, licence_photo_url TEXT,
    state_code TEXT NOT NULL DEFAULT 'AP', lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL,
    is_open INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'PENDING'
      CHECK(status IN ('PENDING','APPROVED','BLOCKED')),
    rating DOUBLE PRECISION NOT NULL DEFAULT 4.6, prep_mins INTEGER NOT NULL DEFAULT 12,
    color TEXT NOT NULL DEFAULT '#5B2A86', created_at BIGINT NOT NULL
  );

CREATE TABLE IF NOT EXISTS riders (
    user_id TEXT PRIMARY KEY REFERENCES users(id), vehicle_no TEXT NOT NULL, dl_no TEXT NOT NULL,
    vehicle_type TEXT, photo_url TEXT, dl_photo_url TEXT,
    is_online INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'PENDING'
      CHECK(status IN ('PENDING','APPROVED','BLOCKED')),
    lat DOUBLE PRECISION, lng DOUBLE PRECISION, last_seen BIGINT, created_at BIGINT NOT NULL
  );

ALTER TABLE riders ADD COLUMN IF NOT EXISTS dl_photo_url TEXT;

CREATE TABLE IF NOT EXISTS oauth_pending (
    token_hash TEXT PRIMARY KEY, google_sub TEXT NOT NULL, email TEXT NOT NULL,
    name TEXT NOT NULL, picture TEXT, role TEXT, expires_at BIGINT NOT NULL, created_at BIGINT NOT NULL
  );

ALTER TABLE oauth_pending ADD COLUMN IF NOT EXISTS role TEXT;

CREATE TABLE IF NOT EXISTS brands (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL,
    approved INTEGER NOT NULL DEFAULT 1, created_at BIGINT NOT NULL
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_brands_name ON brands (lower(name));

CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
    brand_id TEXT NOT NULL REFERENCES brands(id), size_ml INTEGER NOT NULL,
    mrp DOUBLE PRECISION NOT NULL, price DOUBLE PRECISION NOT NULL, stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
    is_active INTEGER NOT NULL DEFAULT 1,
    CHECK(price > 0), CHECK(price <= mrp), UNIQUE(shop_id, brand_id, size_ml)
  );

CREATE TABLE IF NOT EXISTS addresses (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    label TEXT NOT NULL, line TEXT NOT NULL, landmark TEXT NOT NULL DEFAULT '',
    lat DOUBLE PRECISION NOT NULL, lng DOUBLE PRECISION NOT NULL, is_default INTEGER NOT NULL DEFAULT 0,
    created_at BIGINT NOT NULL
  );

CREATE TABLE IF NOT EXISTS orders (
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
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idem ON orders(customer_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id, created_at);

CREATE INDEX IF NOT EXISTS idx_orders_shop ON orders(shop_id, created_at);

CREATE INDEX IF NOT EXISTS idx_orders_rider ON orders(rider_id, created_at);

CREATE TABLE IF NOT EXISTS order_items (
    order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE, product_id TEXT NOT NULL,
    brand_name TEXT NOT NULL, category TEXT NOT NULL, size_ml INTEGER NOT NULL,
    qty INTEGER NOT NULL CHECK(qty > 0), unit_price DOUBLE PRECISION NOT NULL,
    PRIMARY KEY(order_id, product_id)
  );

CREATE TABLE IF NOT EXISTS delivery_codes (
    order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
    customer_id TEXT NOT NULL, code TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0
  );

CREATE TABLE IF NOT EXISTS ledger (
    order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
    shop_share DOUBLE PRECISION NOT NULL DEFAULT 0, rider_share DOUBLE PRECISION NOT NULL DEFAULT 0,
    platform_share DOUBLE PRECISION NOT NULL DEFAULT 0, cash_collected DOUBLE PRECISION NOT NULL DEFAULT 0,
    settled INTEGER NOT NULL DEFAULT 0, created_at BIGINT NOT NULL
  );

CREATE TABLE IF NOT EXISTS problem_reports (
    id TEXT PRIMARY KEY, order_id TEXT NOT NULL, user_id TEXT NOT NULL,
    category TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'OPEN', created_at BIGINT NOT NULL
  );

-- One Google account, email and mobile number can be used once per role (customer, shop, rider).
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_phone_key;
DROP INDEX IF EXISTS idx_users_google_sub;
DROP INDEX IF EXISTS idx_users_email;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_role_phone ON users(role, phone);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_role_google_sub ON users(role, google_sub) WHERE google_sub IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_role_email ON users(role, lower(email)) WHERE email IS NOT NULL;

CREATE OR REPLACE FUNCTION trg_restock_fn() RETURNS trigger AS $$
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
   $$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_restock
   AFTER UPDATE OF status ON orders
   FOR EACH ROW
   WHEN (NEW.status IN ('REJECTED','CANCELLED','RETURNED')
     AND OLD.status NOT IN ('REJECTED','CANCELLED','RETURNED','DELIVERED'))
   EXECUTE FUNCTION trg_restock_fn();

ALTER TABLE users ENABLE ROW LEVEL SECURITY;

ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;

ALTER TABLE state_rules ENABLE ROW LEVEL SECURITY;

ALTER TABLE dry_days ENABLE ROW LEVEL SECURITY;

ALTER TABLE shops ENABLE ROW LEVEL SECURITY;

ALTER TABLE riders ENABLE ROW LEVEL SECURITY;

ALTER TABLE oauth_pending ENABLE ROW LEVEL SECURITY;

ALTER TABLE brands ENABLE ROW LEVEL SECURITY;

ALTER TABLE products ENABLE ROW LEVEL SECURITY;

ALTER TABLE addresses ENABLE ROW LEVEL SECURITY;

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;

ALTER TABLE delivery_codes ENABLE ROW LEVEL SECURITY;

ALTER TABLE ledger ENABLE ROW LEVEL SECURITY;

ALTER TABLE problem_reports ENABLE ROW LEVEL SECURITY;

INSERT INTO state_rules
  (state_code, state_name, min_age, delivery_enabled, open_time, close_time, max_spirit, max_beer)
  VALUES ('AP', 'Andhra Pradesh / Telangana', 21, 1, '00:00', '23:59', 3, 6)
  ON CONFLICT (state_code) DO NOTHING;
