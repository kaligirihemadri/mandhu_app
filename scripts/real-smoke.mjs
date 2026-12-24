/*
 * End-to-end check against a REAL Supabase project (Postgres + Auth).
 * Needs these environment variables: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_DB_URL, GOOGLE_CLIENT_ID.
 * Optional: ADMIN_PHONE, ADMIN_PASSWORD, CLOUDINARY_* keys, UPI_ID.
 * Run: node scripts/real-smoke.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const need = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_DB_URL', 'GOOGLE_CLIENT_ID'];
const missing = need.filter((k) => !(process.env[k] ?? '').trim());
if (missing.length) {
  console.log(`SKIP: missing env vars: ${missing.join(', ')}`);
  process.exit(2);
}
if (!fs.existsSync('dist-server/server.mjs')) {
  console.log('Run npm run build first.');
  process.exit(2);
}

const PORT = 3197;
const base = `http://127.0.0.1:${PORT}`;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
};
const assert = (name, cond, detail = '') => check(name, Boolean(cond), detail);

const child = spawn(process.execPath, ['dist-server/server.mjs'], {
  env: { ...process.env, PORT: String(PORT), USE_PGLITE: '', DEMO_SEED: '' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
child.stdout.on('data', (d) => (logs += d));
child.stderr.on('data', (d) => (logs += d));

function client() {
  let cookie = '';
  return {
    async req(path, { method = 'GET', body } = {}) {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: {
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      for (const c of res.headers.getSetCookie?.() ?? []) if (c.startsWith('br_session=')) cookie = c.split(';')[0];
      let data = null;
      try { data = await res.json(); } catch {}
      return { status: res.status, data };
    },
  };
}

const supabaseUrl = process.env.SUPABASE_URL.trim().replace(/\/+$/, '');
const anonKey = process.env.SUPABASE_ANON_KEY.trim();

try {
  let ready = false;
  for (let i = 0; i < 90 && !ready; i++) {
    try { ready = (await fetch(`${base}/api/auth/config`)).ok; } catch {}
    if (!ready) await new Promise((r) => setTimeout(r, 500));
  }
  assert('server starts against real Supabase Postgres', ready, ready ? '' : logs.slice(-1000));

  if (ready) {
    const anon = client();
    const cfg = await anon.req('/api/auth/config');
    assert('config: Google login enabled (URL + anon key + client ID)',
      cfg.status === 200 && cfg.data.googleConfigured === true, JSON.stringify(cfg.data).slice(0, 200));
    assert('config: DEMO_SEED is off (demoSeeded false)', cfg.data.demoSeeded === false);
    console.log(`INFO  uploadsConfigured=${cfg.data.uploadsConfigured} upiId=${cfg.data.upiId ? 'set' : 'empty'}`);

    const home = await anon.req('/');
    assert('GET / serves the app html', home.status === 200);
    const spa = await fetch(`${base}/shop/login`);
    assert('SPA fallback serves index.html', spa.status === 200 && (await spa.text()).includes('<div id="root">'));

    // Real Supabase Auth must reject a fake Google token through our server.
    const bad = await anon.req('/api/auth/google', { method: 'POST', body: { credential: 'not-a-real-google-token' } });
    assert('real Supabase Auth rejects a fake Google token (401 INVALID_GOOGLE_TOKEN)',
      bad.status === 401 && bad.data?.error === 'INVALID_GOOGLE_TOKEN', `${bad.status} ${JSON.stringify(bad.data).slice(0, 200)}`);

    // RLS: the browser-side anon key must not read or write tables directly.
    const restHeaders = { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' };
    for (const table of ['users', 'orders', 'shops', 'products']) {
      const res = await fetch(`${supabaseUrl}/rest/v1/${table}?select=*&limit=1`, { headers: restHeaders });
      let rows = null;
      try { rows = await res.json(); } catch {}
      const blocked = !res.ok || (Array.isArray(rows) && rows.length === 0);
      assert(`RLS blocks anon read on ${table}`, blocked, `status=${res.status} rows=${Array.isArray(rows) ? rows.length : 'n/a'}`);
    }
    const insert = await fetch(`${supabaseUrl}/rest/v1/users`, {
      method: 'POST',
      headers: restHeaders,
      body: JSON.stringify({ id: 'rls-probe', name: 'probe', phone: '9000000000', role: 'admin', state_code: 'AP', created_at: Date.now() }),
    });
    const insertBody = await insert.text();
    const rlsReject = !insert.ok && /row-level security|permission|denied/i.test(insertBody + insert.status);
    assert('RLS blocks anon write on users', rlsReject, `status=${insert.status} ${insertBody.slice(0, 120)}`);

    // Admin account through the real database.
    if (process.env.ADMIN_PHONE && process.env.ADMIN_PASSWORD) {
      const admin = client();
      const login = await admin.req('/api/auth/login', { method: 'POST', body: { phone: process.env.ADMIN_PHONE.trim(), password: process.env.ADMIN_PASSWORD } });
      assert('admin login with ADMIN_PHONE / ADMIN_PASSWORD', login.status === 200 && login.data?.user?.role === 'admin', `${login.status} ${JSON.stringify(login.data).slice(0, 200)}`);
      if (login.status === 200) {
        const overview = await admin.req('/api/admin/overview');
        assert('admin overview reads real Postgres', overview.status === 200 && typeof overview.data?.stats?.totalOrders === 'number', `${overview.status} ${JSON.stringify(overview.data).slice(0, 200)}`);
        const day = '2031-01-01';
        const add = await admin.req('/api/admin/dry-days', { method: 'POST', body: { day } });
        const read = await admin.req('/api/admin/overview');
        const hasDay = Boolean(read.data?.rules?.dryDays?.includes(day));
        const del = await admin.req(`/api/admin/dry-days/${day}`, { method: 'DELETE' });
        const after = await admin.req('/api/admin/overview');
        assert('admin adds and deletes a dry day in real Postgres',
          add.status === 200 && hasDay && del.status === 200 && !after.data?.rules?.dryDays?.includes(day),
          `add=${add.status} has=${hasDay} del=${del.status}`);
      }
    } else {
      console.log('INFO  ADMIN_PHONE / ADMIN_PASSWORD not set; admin database check skipped');
    }

    // Real Cloudinary signature for a new shop sign-up upload (no file is uploaded here).
    if (cfg.data.uploadsConfigured) {
      const guest = client();
      const token = await guest.req('/api/uploads/signup-token', { method: 'POST', body: { role: 'shop' } });
      const sign = await guest.req('/api/uploads/sign', { method: 'POST', body: { kind: 'shop', signupToken: token.data?.token } });
      const reuse = await guest.req('/api/uploads/sign', { method: 'POST', body: { kind: 'shop', signupToken: token.data?.token } });
      assert('upload signature works with real Cloudinary keys and token is single-use',
        sign.status === 200 && Boolean(sign.data?.signature) && sign.data?.apiKey && reuse.status === 401,
        `sign=${sign.status} reuse=${reuse.status}`);
    } else {
      console.log('INFO  Cloudinary keys not set; upload signature check skipped');
    }

    // Real Google ID token exchange needs a signed-in Google account (done in the browser).
    console.log('INFO  real Google login: sign in with the Google button at /customer (or /shop/register) on the preview URL');
  }
  child.kill('SIGTERM');
} catch (error) {
  console.log('TEST ERROR', error);
  check('unexpected test error', false, String(error));
  child.kill('SIGTERM');
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) {
  console.log('--- server logs (tail) ---');
  console.log(logs.slice(-2500));
  process.exit(1);
}
process.exit(0);
