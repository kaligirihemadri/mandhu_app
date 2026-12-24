/*
 * Local end-to-end check of the Supabase Postgres backend.
 * Uses PGlite (real PostgreSQL engine in-process) and a small mock of Supabase Auth,
 * so it runs without any cloud account. Run: node scripts/pg-smoke.mjs
 */
import { spawn } from 'node:child_process';
import http from 'node:http';

const PORT = 3199;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};
const assert = (name, cond, detail = '') => check(name, Boolean(cond), detail);

const mock = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.url?.startsWith('/auth/v1/token')) {
      let body = {};
      try { body = JSON.parse(raw); } catch {}
      if (body.id_token === 'bad-token' || body.provider !== 'google') {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: 'invalid_grant' }));
        return;
      }
      if (body.id_token === 'valid-google-token-shop') {
        res.end(JSON.stringify({
          access_token: 'mock-access-shop',
          user: {
            id: 'sb-shop-1',
            email: 'shop.owner@example.com',
            user_metadata: { full_name: 'Pending Shop Owner' },
          },
        }));
        return;
      }
      res.end(JSON.stringify({
        access_token: 'mock-access',
        user: {
          id: 'sb-user-1',
          email: 'Test.Customer@Example.com',
          user_metadata: { full_name: 'Test Customer', avatar_url: 'https://example.com/p.jpg' },
        },
      }));
      return;
    }
    res.statusCode = 404;
    res.end('{}');
  });
});
await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
const mockPort = mock.address().port;

const child = spawn(process.execPath, ['dist-server/server.mjs'], {
  env: {
    ...process.env,
    PORT: String(PORT),
    USE_PGLITE: '1',
    DEMO_SEED: '1',
    SUPABASE_URL: `http://127.0.0.1:${mockPort}`,
    SUPABASE_ANON_KEY: 'mock-anon-key',
    GOOGLE_CLIENT_ID: 'test-google-client',
    CLOUDINARY_CLOUD_NAME: 'demo',
    CLOUDINARY_API_KEY: 'demo-key',
    CLOUDINARY_API_SECRET: 'demo-secret',
    UPI_ID: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
child.stdout.on('data', (d) => (logs += d));
child.stderr.on('data', (d) => (logs += d));

const base = `http://127.0.0.1:${PORT}`;
async function waitReady() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`${base}/api/auth/config`);
      if (r.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

function client(target = base) {
  let cookie = '';
  return {
    get cookie() { return cookie; },
    async req(path, { method = 'GET', body } = {}) {
      const res = await fetch(`${target}${path}`, {
        method,
        headers: {
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      const set = res.headers.getSetCookie?.() ?? [];
      for (const c of set) if (c.startsWith('br_session=')) cookie = c.split(';')[0];
      let data = null;
      try { data = await res.json(); } catch {}
      return { status: res.status, data };
    },
  };
}

try {
  const ready = await waitReady();
  assert('server starts with PGlite and creates schema', ready, ready ? '' : logs.slice(-800));
  if (ready) {
    const anon = client();
    const cfg = await anon.req('/api/auth/config');
    assert('config returns googleConfigured', cfg.status === 200 && cfg.data.googleConfigured === true && cfg.data.upiId === '');
    assert('config reports uploads configured', cfg.data.uploadsConfigured === true);

    const home = await anon.req('/');
    assert('GET / serves the app html', home.status === 200);
    const spa = await fetch(`${base}/shop/login`);
    assert('SPA route fallback serves html', spa.status === 200 && (await spa.text()).includes('<div id="root">'));

    const bad = await anon.req('/api/auth/google', { method: 'POST', body: { credential: 'bad-token' } });
    assert('bad Google token rejected via Supabase', bad.status === 401 && bad.data.error === 'INVALID_GOOGLE_TOKEN', JSON.stringify(bad.data));

    const start = await anon.req('/api/auth/google', { method: 'POST', body: { credential: 'good-token' } });
    assert('Google token accepted via Supabase mock', start.status === 200 && start.data.needsProfile === true && start.data.profile.email === 'test.customer@example.com', JSON.stringify(start.data));

    const cust = client();
    const done = await cust.req('/api/auth/google/complete', {
      method: 'POST',
      body: {
        pendingToken: start.data.pendingToken, role: 'customer', name: 'Test Customer', phone: '9876543210',
        acceptedTerms: true, ageConfirmed: true, dob: '1995-01-01',
      },
    });
    assert('Google onboarding creates customer + session', done.status === 200 && done.data.user.role === 'customer', JSON.stringify(done.data));
    const me = await cust.req('/api/auth/me');
    assert('session cookie works for /api/auth/me', me.status === 200 && me.data.user.phone === '9876543210');

    const again = await anon.req('/api/auth/google', { method: 'POST', body: { credential: 'good-token' } });
    assert('linked Google user logs in directly', again.status === 200 && again.data.user?.id === done.data.user.id, JSON.stringify(again.data));

    const addr = await cust.req('/api/addresses', { method: 'POST', body: { label: 'Home', line: 'Flat 1, Test Street, Madhapur', landmark: 'Metro', lat: 17.448, lng: 78.391 } });
    assert('customer adds address', addr.status === 200 && addr.data.addresses.length === 1 && addr.data.addresses[0].isDefault === true, JSON.stringify(addr.data));

    const homeData = await cust.req('/api/home');
    assert('home returns seeded shops', homeData.status === 200 && homeData.data?.shops?.length >= 3, `status=${homeData.status} shops=${homeData.data?.shops?.length} body=${JSON.stringify(homeData.data).slice(0, 200)}`);

    const shop = homeData.data.shops.find((s) => s.id === 's-madhapur');
    const product = shop.products.find((p) => p.stock > 5 && p.category === 'whisky');
    const stockBefore = product.stock;

    const upi = await cust.req('/api/orders', {
      method: 'POST',
      body: { shopId: shop.id, addressId: addr.data.addresses[0].id, payMethod: 'UPI', items: [{ productId: product.id, qty: 1 }] },
    });
    assert('UPI order rejected when UPI_ID is empty', upi.status === 409 && upi.data.error === 'UPI_NOT_AVAILABLE', JSON.stringify(upi.data));

    const order = await cust.req('/api/orders', {
      method: 'POST',
      body: { shopId: shop.id, addressId: addr.data.addresses[0].id, payMethod: 'CASH', items: [{ productId: product.id, qty: 2 }], idempotencyKey: 'smoke-1' },
    });
    assert('customer places cash order', order.status === 200 && Boolean(order.data.orderId), JSON.stringify(order.data));

    const dup = await cust.req('/api/orders', {
      method: 'POST',
      body: { shopId: shop.id, addressId: addr.data.addresses[0].id, payMethod: 'CASH', items: [{ productId: product.id, qty: 2 }], idempotencyKey: 'smoke-1' },
    });
    assert('idempotency returns same order', dup.status === 200 && dup.data.duplicate === true && dup.data.orderId === order.data.orderId);

    const shopClient = client();
    const shopLogin = await shopClient.req('/api/auth/login', { method: 'POST', body: { phone: '9000000002', password: 'demo1234' } });
    assert('seeded shop password login works', shopLogin.status === 200 && shopLogin.data.user.role === 'shop', JSON.stringify(shopLogin.data));

    const acc = await shopClient.req(`/api/shop/orders/${order.data.orderId}/accept`, { method: 'POST', body: {} });
    assert('shop accepts order', acc.status === 200 && acc.data.order.status === 'ACCEPTED', JSON.stringify(acc.data));
    const pack = await shopClient.req(`/api/shop/orders/${order.data.orderId}/pack`, { method: 'POST', body: {} });
    assert('shop packs order', pack.status === 200 && pack.data.order.status === 'PACKED', JSON.stringify(pack.data));

    const riderClient = client();
    const riderLogin = await riderClient.req('/api/auth/login', { method: 'POST', body: { phone: '9000000004', password: 'demo1234' } });
    assert('seeded rider login works', riderLogin.status === 200 && riderLogin.data.user.role === 'rider', JSON.stringify(riderLogin.data));
    const claim = await riderClient.req(`/api/rider/orders/${order.data.orderId}/claim`, { method: 'POST', body: {} });
    assert('rider claims order', claim.status === 200 && claim.data.order.status === 'RIDER_ASSIGNED', JSON.stringify(claim.data));
    const pickup = await riderClient.req(`/api/rider/orders/${order.data.orderId}/pickup`, { method: 'POST', body: {} });
    assert('rider picks up order', pickup.status === 200 && pickup.data.order.status === 'PICKED_UP', JSON.stringify(pickup.data));
    const arrive = await riderClient.req(`/api/rider/orders/${order.data.orderId}/arrive`, { method: 'POST', body: {} });
    assert('rider arrives', arrive.status === 200 && arrive.data.order.status === 'ARRIVED', JSON.stringify(arrive.data));

    const custOrder = await cust.req(`/api/orders/${order.data.orderId}`);
    const code = custOrder.data?.order?.code;
    assert('customer sees delivery code', custOrder.status === 200 && /^\d{4}$/.test(code ?? ''), JSON.stringify(custOrder.data?.order?.code));
    const complete = await riderClient.req(`/api/rider/orders/${order.data.orderId}/complete`, { method: 'POST', body: { ageOk: true, paid: true, code } });
    assert('rider completes delivery', complete.status === 200 && complete.data.order.status === 'DELIVERED' && complete.data.order.paid === true, JSON.stringify(complete.data));

    const storeAfter = await cust.req('/api/home');
    const stockAfter = storeAfter.data.shops.find((s) => s.id === shop.id).products.find((p) => p.id === product.id).stock;
    assert('stock reduced by 2', stockAfter === stockBefore - 2, `${stockBefore} -> ${stockAfter}`);

    const cancelOrder = await cust.req('/api/orders', {
      method: 'POST',
      body: { shopId: shop.id, addressId: addr.data.addresses[0].id, payMethod: 'CASH', items: [{ productId: product.id, qty: 1 }], idempotencyKey: 'smoke-2' },
    });
    const cancel = await cust.req(`/api/orders/${cancelOrder.data.orderId}/cancel`, { method: 'POST', body: {} });
    assert('customer cancels PLACED order', cancel.status === 200 && cancel.data.order.status === 'CANCELLED', JSON.stringify(cancel.data));
    const home2 = await cust.req('/api/home');
    const stock2 = home2.data.shops.find((s) => s.id === shop.id).products.find((p) => p.id === product.id).stock;
    assert('trigger restores stock on cancel', stock2 === stockAfter, `${stockAfter} -> ${stock2}`);

    const admin = client();
    const adminLogin = await admin.req('/api/auth/login', { method: 'POST', body: { phone: '9000000009', password: 'demo1234' } });
    assert('demo admin login works when DEMO_SEED=1', adminLogin.status === 200 && adminLogin.data.user.role === 'admin', JSON.stringify(adminLogin.data));
    const overview = await admin.req('/api/admin/overview');
    assert('admin overview works', overview.status === 200 && overview.data.stats.totalOrders >= 2, JSON.stringify(overview.data?.error ?? ''));
    const rules = await admin.req('/api/admin/rules', { method: 'PATCH', body: { minAge: 21, maxSpirit: 3, maxBeer: 6, openTime: '00:00', closeTime: '23:59', deliveryEnabled: true } });
    assert('admin saves state rules', rules.status === 200 && rules.data.rules.minAge === 21, JSON.stringify(rules.data));
    const dry = await admin.req('/api/admin/dry-days', { method: 'POST', body: { day: '2027-01-26' } });
    assert('admin adds dry day (ON CONFLICT)', dry.status === 200 && dry.data.rules.dryDays.includes('2027-01-26'), JSON.stringify(dry.data));

    const brand = await shopClient.req('/api/shop/brands', { method: 'POST', body: { name: 'royal stag', category: 'whisky' } });
    assert('brand lookup is case-insensitive in Postgres', brand.status === 200 && brand.data.brand.id === 'b-royal-stag', JSON.stringify(brand.data));

    const guest = client();
    const token = await guest.req('/api/uploads/signup-token', { method: 'POST', body: { role: 'shop' } });
    const sign = await guest.req('/api/uploads/sign', { method: 'POST', body: { kind: 'shop', signupToken: token.data.token } });
    const reuse = await guest.req('/api/uploads/sign', { method: 'POST', body: { kind: 'shop', signupToken: token.data.token } });
    assert('signup upload token signs once then fails', sign.status === 200 && Boolean(sign.data.signature) && reuse.status === 401, `${sign.status}/${reuse.status}`);
  }
  child.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 500));

  // Second run: a real (empty) database with ADMIN_* env. No demo data may exist.
  const PORT2 = 3198;
  const base2 = `http://127.0.0.1:${PORT2}`;
  const child2 = spawn(process.execPath, ['dist-server/server.mjs'], {
    env: {
      ...process.env, PORT: String(PORT2), USE_PGLITE: '1',
      SUPABASE_URL: `http://127.0.0.1:${mockPort}`, SUPABASE_ANON_KEY: 'mock-anon-key', GOOGLE_CLIENT_ID: 'test-google-client',
      ADMIN_PHONE: '9000000011', ADMIN_PASSWORD: 'AdminTest123', ADMIN_NAME: 'Owner',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child2.stderr.on('data', (d) => (logs += d));
  let ready2 = false;
  for (let i = 0; i < 60 && !ready2; i++) {
    try { const r = await fetch(`${base2}/api/auth/config`); ready2 = r.ok; } catch {}
    if (!ready2) await new Promise((r) => setTimeout(r, 500));
  }
  assert('empty database starts without admin env errors', ready2);
  if (ready2) {
    const cfg2 = await (await fetch(`${base2}/api/auth/config`)).json();
    assert('DEMO_SEED unset -> demoSeeded false', cfg2.demoSeeded === false);
    const login = async (phone, password) => {
      const res = await fetch(`${base2}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, password }) });
      return { status: res.status, data: await res.json().catch(() => null) };
    };
    const boot = await login('9000000011', 'AdminTest123');
    assert('ADMIN_PHONE/ADMIN_PASSWORD creates admin on first run', boot.status === 200 && boot.data.user.role === 'admin', JSON.stringify(boot.data));
    const demo = await login('9000000009', 'demo1234');
    assert('demo admin login blocked when DEMO_SEED is unset', demo.status === 401 || demo.status === 403, `${demo.status} ${JSON.stringify(demo.data)}`);

    // Verify Fix 1: admin can save state rules on a fresh production database (DEMO_SEED unset).
    const prodAdmin = client(base2);
    await prodAdmin.req('/api/auth/login', { method: 'POST', body: { phone: '9000000011', password: 'AdminTest123' } });
    const savedRules = await prodAdmin.req('/api/admin/rules', {
      method: 'PATCH',
      body: { minAge: 21, maxSpirit: 4, maxBeer: 8, openTime: '10:00', closeTime: '22:00', deliveryEnabled: true },
    });
    const prodOverview = await prodAdmin.req('/api/admin/overview');
    assert(
      'empty DB saves and persists state rules',
      savedRules.status === 200 && prodOverview.data?.rules?.maxSpirit === 4 && prodOverview.data?.rules?.maxBeer === 8 && prodOverview.data?.rules?.openTime === '10:00',
      JSON.stringify(prodOverview.data?.rules),
    );

    // Verify Fix 2: new rider signup starts PENDING and cannot go online until admin approves.
    const newRider = client(base2);
    const riderReg = await newRider.req('/api/auth/register', {
      method: 'POST',
      body: {
        name: 'Pending Rider', phone: '9333300001', password: 'Password123', role: 'rider',
        vehicleType: 'Bike', vehicleNo: 'TS09 ZZ 1111', dlNo: 'DL-TS-2026-11111',
        photoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/bottleroute/rider/test.jpg',
        acceptedTerms: true, ageConfirmed: true,
      },
    });
    const riderPendingOverview = await newRider.req('/api/rider/overview');
    const riderOnlineBlocked = await newRider.req('/api/rider/status', { method: 'PATCH', body: { isOnline: true } });
    assert(
      'new rider signup starts PENDING and is blocked from going online',
      riderReg.status === 200 && riderReg.data?.user?.status === 'PENDING' && riderPendingOverview.data?.pending === true && riderOnlineBlocked.status === 403,
      `${riderReg.status}/${riderReg.data?.user?.status}/${riderOnlineBlocked.status}`,
    );
    const approveRider = await prodAdmin.req('/api/admin/approve', { method: 'POST', body: { kind: 'rider', id: riderReg.data.user.id, status: 'APPROVED' } });
    const riderOnlineAfter = await newRider.req('/api/rider/status', { method: 'PATCH', body: { isOnline: true } });
    assert('approved rider can go online', approveRider.status === 200 && riderOnlineAfter.status === 200 && riderOnlineAfter.data?.isOnline === true);

    // Verify Fix 2: new shop Google signup starts PENDING and cannot open until admin approves.
    const newShop = client(base2);
    const shopGoogle = await newShop.req('/api/auth/google', { method: 'POST', body: { credential: 'valid-google-token-shop' } });
    const shopComplete = await newShop.req('/api/auth/google/complete', {
      method: 'POST',
      body: {
        pendingToken: shopGoogle.data?.pendingToken, role: 'shop', name: 'Pending Shop Owner', phone: '9333300002',
        shopName: 'Pending Wines', licenceNo: 'TS-EXC-PEND-1', area: 'Madhapur', address: 'Plot 99, Main Road, Madhapur',
        lat: 17.445, lng: 78.386,
        photoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/bottleroute/shop/test.jpg',
        licencePhotoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/bottleroute/licence/test.jpg',
        acceptedTerms: true, ageConfirmed: true,
      },
    });
    const shopPendingOverview = await newShop.req('/api/shop/overview');
    const shopOpenBlocked = await newShop.req('/api/shop/settings', { method: 'PATCH', body: { isOpen: true } });
    assert(
      'new shop signup starts PENDING and is blocked from opening',
      shopComplete.status === 200 && shopComplete.data?.user?.status === 'PENDING' && shopPendingOverview.data?.pending === true && shopOpenBlocked.status === 403,
      `${shopComplete.status}/${shopComplete.data?.user?.status}/${shopOpenBlocked.status}`,
    );
    const approveShop = await prodAdmin.req('/api/admin/approve', { method: 'POST', body: { kind: 'shop', id: shopPendingOverview.data.shop.id, status: 'APPROVED' } });
    const shopOpenAfter = await newShop.req('/api/shop/settings', { method: 'PATCH', body: { isOpen: true } });
    assert('approved shop can open', approveShop.status === 200 && shopOpenAfter.status === 200 && shopOpenAfter.data?.isOpen === true);
  }
  child2.kill('SIGTERM');
} catch (error) {
  console.log('TEST ERROR', error);
  check('unexpected test error', false, String(error));
} finally {
  mock.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log('--- server logs (tail) ---');
  console.log(logs.slice(-2500));
  process.exit(1);
}
process.exit(0);
