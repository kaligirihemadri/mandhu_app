# Host BottleRoute on Cloudflare Workers with D1

BottleRoute runs on Cloudflare Workers (API + static files) and Cloudflare D1 (database).
Render and Vercel cannot run this backend as it is. Use this guide for a real Cloudflare deploy.

## What you need

- A Cloudflare account (free plan is enough to start).
- Node.js 20 or newer.
- This repo on your machine.

## 1. Build and log in

```bash
npm install
npm run build
npx wrangler login
```

If you cannot open a browser, make a Cloudflare API token (Workers Scripts: Edit, D1: Edit, Account Settings: Read) and run commands with:

```bash
export CLOUDFLARE_API_TOKEN="your-token"
export CLOUDFLARE_ACCOUNT_ID="your-account-id"
```

Do not put these tokens in app files or in git.

## 2. Create the D1 database

```bash
npm run db:create
```

Wrangler prints a `database_id`. Copy it into `wrangler.jsonc`:

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "bottleroute",
    "database_id": "PASTE-YOUR-REAL-ID-HERE"
  }
]
```

The binding name must stay `DB`. The worker creates all tables, indexes and triggers on the first request. No SQL migration file is needed.

## 3. Set the worker variables and secrets

Run each command and paste the value when Wrangler asks. Use `secret put` for every key so values never go into the repo or the dashboard as plain text.

```bash
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put CLOUDINARY_CLOUD_NAME
npx wrangler secret put CLOUDINARY_API_KEY
npx wrangler secret put CLOUDINARY_API_SECRET
npx wrangler secret put UPI_ID
npx wrangler secret put ADMIN_PHONE
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put ADMIN_NAME
```

What each one does:

| Name | Needed? | Meaning |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | Customer and shop Google login | Web client ID from Google Cloud Console. Not a secret, but keep it here. |
| `CLOUDINARY_CLOUD_NAME` | Shop and rider photo uploads | Cloudinary cloud name. |
| `CLOUDINARY_API_KEY` | Photo uploads | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | Photo uploads | Cloudinary API secret. Never send this to the browser. |
| `CLOUDINARY_URL` | Optional | You can set this one value instead of the three above. |
| `UPI_ID` | UPI at the door | Your real UPI collect ID, for example `yourbusiness@bank`. Leave it empty to turn UPI off. The app shows cash only when it is empty. |
| `ADMIN_PHONE` | Admin panel | 10-digit mobile number for the first admin login. |
| `ADMIN_PASSWORD` | Admin panel | Password for the admin login. Use 8 or more characters. |
| `ADMIN_NAME` | Optional | Name shown in the admin panel. Default is `Admin`. |
| `DEMO_SEED` | Demo only | Leave it unset for a real launch. Set to `1` only for a test database with demo shops, products and users. |

The admin account is created on the first request when the phone is new. Change the password later with `npx wrangler secret put ADMIN_PASSWORD` after changing the phone, or delete the admin row from D1 and set a new password.

## 4. Google login setup

In Google Cloud Console:

1. Create an OAuth client ID of type **Web application**.
2. Add **Authorized JavaScript origins**:
   - `https://bottleroute.<your-subdomain>.workers.dev` (your real Worker URL)
   - your custom domain, if you add one
3. No redirect URI and no client secret are needed. The app checks the Google ID token on the server.
4. Put the client ID in `GOOGLE_CLIENT_ID` from step 3.

## 5. Cloudinary setup

1. Create a free Cloudinary account and copy the cloud name, API key and API secret from the dashboard.
2. Put them in `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`.
3. The server signs each upload. Uploads from a new shop or rider sign-up need a short-lived token from the server, so random callers cannot get unlimited signed uploads.

## 6. Deploy

```bash
npm run deploy:worker
```

This builds the app and runs `wrangler deploy`. Wrangler prints the live URL, for example `https://bottleroute.<subdomain>.workers.dev`.

Open the URL and check:

- `/admin/login` → log in with `ADMIN_PHONE` and `ADMIN_PASSWORD`.
- `/customer` → Google button appears when `GOOGLE_CLIENT_ID` is set.
- `/shop/register` → Google sign-up, then licence and shop photo upload.
- `/rider/register` → rider sign-up with photo upload.

## 7. Custom domain (optional)

In the Cloudflare dashboard, open **Workers & Pages → bottleroute → Settings → Domains & Routes → Add custom domain**.
Add the new domain to Google **Authorized JavaScript origins** too.

## 8. After a code change

```bash
npm run typecheck
npm run build
npm run deploy:worker
```

## Useful checks

```bash
npx wrangler d1 list
npx wrangler tail
```

`wrangler tail` shows live worker logs and API errors.

## Local test with wrangler

```bash
npm run build
npx wrangler dev --local --config wrangler.jsonc --port 8787
```

For local demo data, pass `--var DEMO_SEED:1`. For local Google and upload tests, add the same variables with `--var NAME:value`.

## Freebuff Sites

The current preview runs on Freebuff Sites (also Cloudflare Workers). Add the same values in **Sites → Secrets**, then redeploy the preview or publish production. The build uses `sites.manifest.json` and `dist-api/worker.js`.
