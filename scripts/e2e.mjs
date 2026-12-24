/* End-to-end API smoke test against a running local server (USE_PGLITE=1 DEMO_SEED=1 npm start). */
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000';

class Client {
  constructor(name) { this.name = name; this.cookie = ''; }
  async call(path, method = 'GET', body) {
    const res = await fetch(BASE + path, {
      method,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(this.cookie ? { Cookie: this.cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const sc = res.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0];
    let data = null;
    try { data = await res.json(); } catch { /* non-JSON */ }
    return { status: res.status, data };
  }
  async login(phone) {
    const r = await this.call('/api/auth/login', 'POST', { phone, password: 'demo1234' });
    if (r.status !== 200) throw new Error(this.name + ' login failed ' + JSON.stringify(r));
    return r.data.user;
  }
}

let failed = 0;
const ok = (cond, msg) => {
  if (!cond) { failed++; console.error('FAIL:', msg); } else console.log('PASS:', msg);
};

const anon = new Client('anon');
let r = await anon.call('/api/auth/me');
ok(r.status === 401, 'unauthenticated /me is 401');

r = await anon.call('/api/auth/config');
ok(r.status === 200 && typeof r.data.googleConfigured === 'boolean' && typeof r.data.uploadsConfigured === 'boolean', 'auth config endpoint returns Google and upload flags');
const authConfig = r.data;
if (!authConfig.googleConfigured) {
  r = await anon.call('/api/auth/google', 'POST', { credential: 'test-token' });
  ok(r.status === 503 && r.data.error === 'GOOGLE_NOT_CONFIGURED', 'Google login reports not configured when client id is missing');
} else {
  r = await anon.call('/api/auth/google', 'POST', { credential: 'bad.token.value' });
  ok(r.status === 401 && r.data.error === 'INVALID_GOOGLE_TOKEN', 'Google login rejects an invalid ID token');
}
if (!authConfig.uploadsConfigured) {
  r = await anon.call('/api/uploads/sign', 'POST', { kind: 'shop' });
  ok(r.status === 503 && r.data.error === 'UPLOADS_NOT_CONFIGURED', 'photo upload reports Cloudinary not configured');
} else {
  r = await anon.call('/api/uploads/sign', 'POST', { kind: 'shop', signup: true });
  ok(r.status === 401, 'photo upload signing rejects a random caller without a signup token');
  r = await anon.call('/api/uploads/signup-token', 'POST', { role: 'shop' });
  ok(r.status === 200 && typeof r.data.token === 'string', 'signup upload token issued');
  const shopUploadToken = r.data.token;
  r = await anon.call('/api/uploads/sign', 'POST', { kind: 'rider', signupToken: shopUploadToken });
  ok(r.status === 401, 'shop signup token cannot sign a rider upload');
  r = await anon.call('/api/uploads/sign', 'POST', { kind: 'shop', signupToken: shopUploadToken });
  ok(r.status === 200 && !!r.data.cloudName && !!r.data.signature && r.data.folder === 'bottleroute/shop', 'photo upload signs Cloudinary params with a signup token');
  r = await anon.call('/api/uploads/sign', 'POST', { kind: 'shop', signupToken: shopUploadToken });
  ok(r.status === 401, 'signup upload token is single use');
}
r = await anon.call('/api/auth/google/complete', 'POST', { pendingToken: 'not-a-real-token', role: 'customer', phone: '9099999999', acceptedTerms: true, ageConfirmed: true, dob: '1995-01-01', name: 'Test User' });
ok(r.status === 400 && r.data.error === 'GOOGLE_SESSION_EXPIRED', 'Google profile completion rejects an invalid pending token');

const cust = new Client('customer');
const cu = await cust.login('9000000001');
ok(cu.role === 'customer', 'customer login');
const cust2 = new Client('customer2');
await cust2.login('9000000010');

r = await cust.call('/api/home');
ok(r.status === 200 && r.data.shops.length >= 3 && r.data.shops.some((s) => s.id === 's-madhapur'), 'home lists approved shops including seeded ones, got ' + r.data?.shops?.length);
const shop = r.data.shops.find((s) => s.id === 's-madhapur');
const prod = shop.products.find((p) => p.brandName === 'Royal Stag' && p.sizeMl === 750);
const stockBefore = prod.stock;
const addr = r.data.addresses[0];
ok(!!addr, 'customer has default address');

// Registration rules: terms/age ticks, underage, mandatory phone
const bad = new Client('underage');
const year = new Date(Date.now() + 330 * 60000).getUTCFullYear() - 18;
r = await bad.call('/api/auth/register', 'POST', { name: 'No Terms', phone: '9111111111', password: 'demo1234', role: 'customer', dob: '1995-01-01' });
ok(r.status === 400 && r.data.error === 'TERMS_REQUIRED', 'sign-up blocked without age and rules ticks');
r = await bad.call('/api/auth/register', 'POST', { name: 'No Phone', phone: '', password: 'demo1234', role: 'rider', vehicleType: 'Bike', vehicleNo: 'TS01 AA 0001', dlNo: 'DL-TEST-1', photoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/bottleroute/rider/test.jpg', acceptedTerms: true, ageConfirmed: true });
ok(r.status === 400 && r.data.error === 'BAD_PHONE', 'mobile number is mandatory');
r = await bad.call('/api/auth/register', 'POST', { name: 'Test Minor', phone: '9111111111', password: 'demo1234', role: 'customer', dob: `${year}-01-01`, acceptedTerms: true, ageConfirmed: true });
if (authConfig.googleConfigured) {
  ok(r.status === 403 && r.data.error === 'USE_GOOGLE', 'new customer registration requires Google when configured');
} else {
  ok(r.status === 403 && r.data.error === 'AGE_NOT_ELIGIBLE', 'underage registration blocked');
}

// Existing users must accept terms once; missing ticks are rejected
const termsC = new Client('terms');
await termsC.login('9000000004');
r = await termsC.call('/api/auth/accept-terms', 'POST', { acceptedTerms: false, ageConfirmed: false });
ok(r.status === 400 && r.data.error === 'TERMS_REQUIRED', 'accept-terms rejects missing ticks');
r = await termsC.call('/api/auth/accept-terms', 'POST', { acceptedTerms: true, ageConfirmed: true });
ok(r.status === 200 && r.data.user.termsAccepted === true, 'existing user can accept terms and age');

// Quantity limit and bad cart
r = await cust.call('/api/orders', 'POST', { shopId: 's-madhapur', addressId: addr.id, payMethod: 'CASH', idempotencyKey: 'limit-' + Date.now(), items: [{ productId: prod.id, qty: 4 }] });
ok(r.status === 409 && r.data.error === 'QUANTITY_LIMIT', 'quantity limit enforced server-side');
r = await cust.call('/api/orders', 'POST', { shopId: 's-madhapur', addressId: addr.id, payMethod: 'CASH', idempotencyKey: 'bad-' + Date.now(), items: [] });
ok(r.status === 400 && r.data.error === 'BAD_CART', 'empty cart rejected');

// Place order + idempotency + stock
const idem = 'test-' + Date.now();
const orderBody = { shopId: 's-madhapur', addressId: addr.id, payMethod: 'CASH', idempotencyKey: idem, items: [{ productId: prod.id, qty: 2 }] };
r = await cust.call('/api/orders', 'POST', orderBody);
ok(r.status === 200 && r.data.orderId, 'order placed: ' + (r.data.orderId || JSON.stringify(r.data)));
const orderId = r.data.orderId;
r = await cust.call('/api/orders', 'POST', orderBody);
ok(r.status === 200 && r.data.orderId === orderId, 'idempotent retry returns same order');
r = await cust.call('/api/home');
const prodAfter = r.data.shops.find((s) => s.id === 's-madhapur').products.find((p) => p.id === prod.id);
ok(prodAfter.stock === stockBefore - 2, `stock reserved ${stockBefore} -> ${prodAfter.stock}`);

// Customer detail and privacy
r = await cust.call('/api/orders/' + orderId);
const code = r.data.order.code;
ok(r.status === 200 && /^\d{4}$/.test(code || ''), 'customer sees 4-digit code ' + code);
ok(r.data.order.total === 890 * 2 + 50, 'server total ' + r.data.order.total);
r = await cust2.call('/api/orders/' + orderId);
ok(r.status === 403, 'another customer cannot view the order');
r = await riderLogin('9000000004');
const riderC = new Client('rider');
const riderUser = await riderC.login('9000000004');
r = await riderC.call('/api/orders/' + orderId);
ok(r.status === 403, 'unassigned rider cannot view the order');

// Shop
const shopC = new Client('shop');
await shopC.login('9000000002');
r = await shopC.call('/api/shop/overview');
ok(r.status === 200 && r.data.orders.some((o) => o.id === orderId), 'shop sees order');
const shopView = r.data.orders.find((o) => o.id === orderId);
ok(shopView.code === undefined, 'shop cannot see code');
r = await shopC.call(`/api/shop/orders/${orderId}/accept`, 'POST', {});
ok(r.status === 200 && r.data.order.status === 'ACCEPTED', 'shop accepted');
r = await shopC.call(`/api/shop/orders/${orderId}/pack`, 'POST', {});
ok(r.status === 200 && r.data.order.status === 'PACKED', 'shop packed');

// Rider
r = await riderC.call('/api/rider/overview');
ok(r.status === 200, 'rider overview 200, got ' + r.status);
ok(r.data?.available?.some((o) => o.id === orderId), 'rider sees packed order');
ok(r.data?.earnings && typeof r.data.earnings.todayFees === 'number', 'rider earnings object present');
r = await riderC.call(`/api/rider/orders/${orderId}/claim`, 'POST', {});
ok(r.status === 200 && r.data.order.status === 'RIDER_ASSIGNED', 'rider claimed');
ok(r.data.order.code === undefined, 'rider cannot see code');
r = await riderC.call(`/api/rider/orders/${orderId}/claim`, 'POST', {});
ok(r.status === 409, 'second claim rejected');
r = await riderC.call(`/api/rider/orders/${orderId}/pickup`, 'POST', {});
ok(r.status === 200 && r.data.order.status === 'PICKED_UP', 'rider picked up');
r = await riderC.call('/api/rider/location', 'POST', { lat: 17.446, lng: 78.388 });
ok(r.status === 200 && r.data.updated === true, 'rider location updated');
r = await cust.call('/api/orders/' + orderId);
ok(r.data.order.rider && Math.abs(r.data.order.rider.lat - 17.446) < 0.0001, 'customer sees live rider location');
r = await riderC.call(`/api/rider/orders/${orderId}/arrive`, 'POST', {});
ok(r.status === 200 && r.data.order.status === 'ARRIVED', 'rider arrived');

// Doorstep checks
const wrong = code === '1234' ? '5678' : '1234';
r = await riderC.call(`/api/rider/orders/${orderId}/complete`, 'POST', { code: wrong, ageOk: true, paid: true });
ok(r.status === 400 && r.data.error === 'WRONG_CODE' && r.data.attemptsLeft === 4, 'wrong code rejected, 4 attempts left');
r = await riderC.call(`/api/rider/orders/${orderId}/complete`, 'POST', { code, ageOk: false, paid: true });
ok(r.status === 400 && r.data.error === 'CHECK_AGE', 'ID check enforced');
r = await riderC.call(`/api/rider/orders/${orderId}/complete`, 'POST', { code, ageOk: true, paid: false });
ok(r.status === 400 && r.data.error === 'COLLECT_PAYMENT', 'payment enforced');
r = await riderC.call(`/api/rider/orders/${orderId}/complete`, 'POST', { code, ageOk: true, paid: true });
ok(r.status === 200 && r.data.order.status === 'DELIVERED' && r.data.order.paid === true, 'delivery completed with correct code');
r = await cust.call('/api/orders/' + orderId);
ok(r.data.order.status === 'DELIVERED' && r.data.order.paid === true, 'customer sees DELIVERED and paid');
r = await riderC.call('/api/rider/overview');
ok(r.status === 200 && r.data.earnings.todayDeliveries >= 1 && r.data.earnings.todayFees >= 40, 'rider earnings updated ' + JSON.stringify(r.data?.earnings));
ok((r.data?.earnings?.shopDue || 0) >= Math.round(1780 * 0.9), 'rider cash settlement shop due');
r = await shopC.call('/api/shop/overview');
ok(r.data.stats.todaySales >= 1780, 'shop sales updated ' + r.data.stats.todaySales);
r = await cust.call('/api/orders/' + orderId + '/report', 'POST', { category: 'Other', note: 'Automated test report' });
ok(r.status === 200, 'problem report accepted');

// Customer cancel before shop accepts: stock returns
r = await cust.call('/api/home');
const beforeCancelStock = r.data.shops.find((s) => s.id === 's-madhapur').products.find((p) => p.id === prod.id).stock;
const payMethod = authConfig.upiId ? 'UPI' : 'CASH';
if (!authConfig.upiId) {
  const upiTry = await cust.call('/api/orders', 'POST', { shopId: 's-madhapur', addressId: addr.id, payMethod: 'UPI', idempotencyKey: 'upi-off-' + Date.now(), items: [{ productId: prod.id, qty: 1 }] });
  ok(upiTry.status === 409 && upiTry.data.error === 'UPI_NOT_AVAILABLE', 'UPI order is rejected when UPI_ID is not set');
}
r = await cust.call('/api/orders', 'POST', { shopId: 's-madhapur', addressId: addr.id, payMethod, idempotencyKey: 'cancel-' + Date.now(), items: [{ productId: prod.id, qty: 1 }] });
const cancelId = r.data.orderId;
const afterPlaceStock = (await cust.call('/api/home')).data.shops.find((s) => s.id === 's-madhapur').products.find((p) => p.id === prod.id).stock;
ok(afterPlaceStock === beforeCancelStock - 1, `new order reserved one bottle ${beforeCancelStock} -> ${afterPlaceStock}`);
r = await cust.call('/api/orders/' + cancelId);
const cancelCode = r.data.order.code;
ok(r.data.order.payMethod === payMethod && !!cancelCode, `${payMethod} order created with code`);
r = await cust.call(`/api/orders/${cancelId}/cancel`, 'POST', {});
ok(r.status === 200 && r.data.order.status === 'CANCELLED', 'customer cancelled before accept');
r = await cust.call('/api/home');
const afterCancelStock = r.data.shops.find((s) => s.id === 's-madhapur').products.find((p) => p.id === prod.id).stock;
ok(afterCancelStock === beforeCancelStock, `cancel restored stock ${afterPlaceStock} -> ${afterCancelStock}`);
r = await shopC.call(`/api/shop/orders/${cancelId}/accept`, 'POST', {});
ok(r.status === 409, 'cancelled order cannot be accepted');

// Admin: reports, no code, kill switch, dry day, cancel active order, product update
const admin = new Client('admin');
await admin.login('9000000009');
r = await admin.call('/api/admin/overview');
ok(r.status === 200 && r.data.reports.some((x) => x.note === 'Automated test report'), 'admin sees report');
ok(r.data.orders.some((o) => o.id === orderId), 'admin sees delivered order');
ok(r.data.orders.find((o) => o.id === orderId)?.code === undefined, 'admin does not receive customer code');

// Active order for admin cancel test
r = await cust.call('/api/orders', 'POST', { shopId: 's-madhapur', addressId: addr.id, payMethod: 'CASH', idempotencyKey: 'admin-cancel-' + Date.now(), items: [{ productId: prod.id, qty: 1 }] });
const adminCancelId = r.data.orderId;
r = await admin.call(`/api/admin/orders/${adminCancelId}/cancel`, 'POST', { reason: 'Test admin cancel' });
ok(r.status === 200, 'admin cancelled active order');

// Kill switch blocks new orders
r = await admin.call('/api/admin/rules', 'PATCH', { minAge: 21, maxSpirit: 3, maxBeer: 6, openTime: '00:00', closeTime: '23:59', deliveryEnabled: false });
ok(r.status === 200 && r.data.rules.deliveryEnabled === false, 'kill switch off');
r = await cust.call('/api/orders', 'POST', { shopId: 's-madhapur', addressId: addr.id, payMethod: 'CASH', idempotencyKey: 'kill-' + Date.now(), items: [{ productId: prod.id, qty: 1 }] });
ok(r.status === 409 && r.data.error === 'NOT_ALLOWED_IN_STATE', 'kill switch blocks order server-side');

// Dry day blocks new orders
const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
r = await admin.call('/api/admin/rules', 'PATCH', { minAge: 21, maxSpirit: 3, maxBeer: 6, openTime: '00:00', closeTime: '23:59', deliveryEnabled: true });
r = await admin.call('/api/admin/dry-days', 'POST', { day: today });
ok(r.status === 200 && r.data.rules.dryDays.includes(today), 'dry day added for today');
r = await cust.call('/api/orders', 'POST', { shopId: 's-madhapur', addressId: addr.id, payMethod: 'CASH', idempotencyKey: 'dry-' + Date.now(), items: [{ productId: prod.id, qty: 1 }] });
ok(r.status === 409 && r.data.error === 'DRY_DAY', 'dry day blocks order server-side');
r = await admin.call(`/api/admin/dry-days/${today}`, 'DELETE');
ok(r.status === 200 && !r.data.rules.dryDays.includes(today), 'dry day removed');

// Shop inventory: price above MRP rejected, valid edit accepted
r = await shopC.call(`/api/shop/products/${prod.id}`, 'PATCH', { price: prod.mrp + 50 });
ok(r.status === 400 && r.data.error === 'PRICE_ABOVE_MRP', 'price above MRP rejected');
r = await shopC.call(`/api/shop/products/${prod.id}`, 'PATCH', { price: prod.price });
ok(r.status === 200 && r.data.product.price === prod.price, 'valid price update accepted');
r = await shopC.call('/api/shop/products', 'POST', { brandId: 'b-old-monk', sizeMl: 180, mrp: 180, price: 170, stock: 7 });
ok(r.status === 200 && r.data.product.stock >= 7, 'shop added a new size to inventory');

// Brand request goes live right away (no admin step)
const brandName = 'Test Reserve ' + Date.now();
r = await shopC.call('/api/shop/brands', 'POST', { name: brandName, category: 'whisky' });
ok(r.status === 200 && r.data.pending === false && r.data.brand.approved === true, 'shop added a new brand directly');
const brandId = r.data.brand.id;
r = await shopC.call('/api/shop/products', 'POST', { brandId, sizeMl: 750, mrp: 2000, price: 1900, stock: 5 });
ok(r.status === 200, 'new brand can be added to inventory');

// New shop registration: mandatory phone, location, licence photo and shop photo
existingShop: {
  const newShopPhone = '92222' + String(Date.now()).slice(-5);
  const newShopC = new Client('newshop');
  const photo = 'https://res.cloudinary.com/demo/image/upload/v1/bottleroute/shops/test.jpg';
  const licence = 'https://res.cloudinary.com/demo/image/upload/v1/bottleroute/licence/test.jpg';
  const base = { name: 'Test Owner', phone: newShopPhone, password: 'demo1234', role: 'shop', shopName: 'Test Wines', licenceNo: 'TS-TEST-' + Date.now(), area: 'Kondapur', address: 'Test address, Kondapur', lat: 17.4948, lng: 78.3996, photoUrl: photo, licencePhotoUrl: licence };
  r = await newShopC.call('/api/auth/register', 'POST', { ...base, acceptedTerms: true, ageConfirmed: true, phone: '' });
  ok(r.status === 400 && r.data.error === 'BAD_PHONE', 'shop sign-up requires a mobile number');
  if (!authConfig.googleConfigured) {
    r = await newShopC.call('/api/auth/register', 'POST', { ...base, acceptedTerms: true, ageConfirmed: true, photoUrl: '' });
    ok(r.status === 400 && r.data.error === 'BAD_SHOP_PHOTO', 'shop sign-up requires a real shop photo');
    r = await newShopC.call('/api/auth/register', 'POST', { ...base, acceptedTerms: true, ageConfirmed: true, licencePhotoUrl: '' });
    ok(r.status === 400 && r.data.error === 'BAD_LICENCE_PHOTO', 'shop sign-up requires a licence photo');
    r = await newShopC.call('/api/auth/register', 'POST', { ...base, acceptedTerms: true, ageConfirmed: true, lat: undefined, lng: undefined });
    ok(r.status === 400 && r.data.error === 'BAD_LOCATION', 'shop sign-up requires location access');
  }
  if (authConfig.googleConfigured) {
    r = await newShopC.call('/api/auth/register', 'POST', { ...base, acceptedTerms: true, ageConfirmed: true });
    ok(r.status === 403 && r.data.error === 'USE_GOOGLE', 'new shop sign-up requires Google when configured');
    break existingShop;
  }
  r = await newShopC.call('/api/auth/register', 'POST', { ...base, acceptedTerms: true, ageConfirmed: true });
  ok(r.status === 200 && r.data.user.role === 'shop' && r.data.user.status === 'PENDING' && r.data.user.termsAccepted === true, 'new shop registered as pending approval');
  r = await newShopC.call('/api/shop/overview');
  const newShopId = r.data.shop?.id;
  ok(r.status === 200 && r.data.pending === true && r.data.pendingStatus === 'PENDING' && !!newShopId, 'new shop sees pending approval screen');
  ok(r.data.shop?.photoUrl === photo && r.data.shop?.licencePhotoUrl === licence, 'shop photos are saved and returned');
  r = await newShopC.call('/api/shop/settings', 'PATCH', { isOpen: true });
  ok(r.status === 403 && r.data.error === 'NOT_APPROVED', 'pending shop cannot open before approval');
  r = await admin.call('/api/admin/approve', 'POST', { kind: 'shop', id: newShopId, status: 'APPROVED' });
  ok(r.status === 200, 'admin approves new shop');
  r = await newShopC.call('/api/shop/settings', 'PATCH', { isOpen: true });
  ok(r.status === 200 && r.data.isOpen === true, 'approved shop can open for orders');
  const newName = 'Test Wines Updated ' + String(Date.now()).slice(-4);
  r = await newShopC.call('/api/shop/profile', 'PATCH', { name: newName, photoUrl: photo, licencePhotoUrl: licence });
  ok(r.status === 200, 'shop can update its name and photos');
  r = await newShopC.call('/api/shop/overview');
  ok(r.data.shop?.name === newName, 'shop profile name is published');
}

// New rider registration: Rapido-style details and photo
const newRiderPhone = '94444' + String(Date.now()).slice(-5);
const newRiderC = new Client('newrider');
const riderPhoto = 'https://res.cloudinary.com/demo/image/upload/v1/bottleroute/rider/test.jpg';
const riderBase = { name: 'Test Rider', phone: newRiderPhone, password: 'demo1234', role: 'rider', vehicleType: 'Bike', vehicleNo: 'TS01 XY 9999', dlNo: 'DL-TEST-' + Date.now(), photoUrl: riderPhoto, acceptedTerms: true, ageConfirmed: true };
r = await newRiderC.call('/api/auth/register', 'POST', { ...riderBase, photoUrl: '' });
ok(r.status === 400 && r.data.error === 'BAD_RIDER_PHOTO', 'driver sign-up requires a photo');
r = await newRiderC.call('/api/auth/register', 'POST', { ...riderBase, vehicleType: '' });
ok(r.status === 400 && r.data.error === 'BAD_VEHICLE_TYPE', 'driver sign-up requires a vehicle type');
r = await newRiderC.call('/api/auth/register', 'POST', riderBase);
const newRiderId = r.data.user?.id;
ok(r.status === 200 && r.data.user.role === 'rider' && r.data.user.status === 'PENDING' && r.data.user.termsAccepted === true, 'new driver registered as pending approval');
r = await newRiderC.call('/api/rider/overview');
ok(r.status === 200 && r.data.pending === true && r.data.pendingStatus === 'PENDING' && r.data.rider?.status === 'PENDING', 'new driver sees pending approval screen');
ok(r.data.rider?.vehicleType === 'Bike' && r.data.rider?.photoUrl === riderPhoto, 'driver vehicle type and photo are saved');
r = await newRiderC.call('/api/rider/status', 'PATCH', { isOnline: true });
ok(r.status === 403 && r.data.error === 'NOT_APPROVED', 'pending driver cannot go online before approval');
r = await admin.call('/api/admin/approve', 'POST', { kind: 'rider', id: newRiderId, status: 'APPROVED' });
ok(r.status === 200, 'admin approves new driver');
r = await newRiderC.call('/api/rider/status', 'PATCH', { isOnline: true });
ok(r.status === 200 && r.data.isOnline === true, 'approved driver can go online');

console.log(failed === 0 ? '\nALL CHECKS PASSED' : `\n${failed} CHECK(S) FAILED`);
process.exitCode = failed === 0 ? 0 : 1;

async function riderLogin(phone) {
  const temp = new Client('temp');
  return temp.login(phone);
}
