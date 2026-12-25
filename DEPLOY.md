# Deploy Rapid Mandhu with Supabase, Vercel and Render

Rapid Mandhu uses:

- **Supabase Postgres** for the database (with Row Level Security ON for every table).
- **Supabase Auth** for Google login (customer and wine shop apps).
- **Vercel** or **Render** to run the Node server and the React app.
- **Cloudinary** for shop, licence and rider photo uploads.

Customers, wine shops and drivers all log in with **Continue with Google**. First-time users add their mobile number (mandatory, no OTP), role details, documents and accept the user agreement. Only the admin panel uses phone + password.

---

## 1. Create the Supabase project

1. Sign in at supabase.com and create a new project. Keep the database password safe.
2. Open **SQL Editor**, paste the contents of `supabase/schema.sql`, and run it once.
   The server also creates the schema on first start, so this step only saves the first request some time.
3. Open **Project Settings -> API** and copy:
   - **Project URL** -> `SUPABASE_URL`
   - **anon / publishable key** -> `SUPABASE_ANON_KEY`
4. Open **Connect** (top bar) -> **Connection string** -> **URI** and copy the connection string.
   Use the **Session pooler** URI for serverless (Vercel). It looks like:
   `postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`
   This is `SUPABASE_DB_URL`. The password is your database password.

### Row Level Security

`supabase/schema.sql` turns RLS ON for every table and adds no browser policies.
So the anon key in the browser cannot read or write any table directly.
Only the server, which connects with the Postgres connection string, can read and write data.

## 2. Enable Google login in Supabase

1. In Google Cloud Console, create an OAuth client ID of type **Web application**.
2. Under **Authorized JavaScript origins**, add your live URLs:
   - `https://your-app.vercel.app`
   - `https://your-app.onrender.com` (if you use Render)
   - your custom domain, if you add one
   - `http://localhost:3000` (for local tests)
3. In Supabase: **Authentication -> Providers -> Google** -> enable it.
   Paste the **Client ID** and **Client Secret** from Google Cloud Console and save.
4. Copy the same **Client ID** into `GOOGLE_CLIENT_ID` for the app.
   The app uses it to show the Google button. Supabase verifies the Google token on the server
   through `POST <SUPABASE_URL>/auth/v1/token?grant_type=id_token`.

No redirect URL is needed for this flow.

## 3. Environment variables

Add these in Vercel (**Project -> Settings -> Environment Variables**) or Render (**Environment**).
Never put real values in git.

| Name | Needed? | Meaning |
| --- | --- | --- |
| `SUPABASE_DB_URL` | Yes | Supabase Postgres connection string (session pooler URI). |
| `SUPABASE_URL` | Yes | Supabase project URL. |
| `SUPABASE_ANON_KEY` | Yes | Supabase anon / publishable key. |
| `GOOGLE_CLIENT_ID` | Yes | Google OAuth Web client ID (same one enabled in Supabase). Not a secret. |
| `CLOUDINARY_CLOUD_NAME` | Photo uploads | Cloudinary cloud name. |
| `CLOUDINARY_API_KEY` | Photo uploads | Cloudinary API key. |
| `CLOUDINARY_API_SECRET` | Photo uploads | Cloudinary API secret. Never send it to the browser. |
| `CLOUDINARY_URL` | Optional | One value instead of the three Cloudinary values. |
| `UPI_ID` | UPI at the door | Your real UPI collect ID, for example `yourbusiness@bank`. Leave empty to turn UPI off (cash only). |
| `ADMIN_PHONE` | Admin panel | 10-digit mobile number for the first admin login. |
| `ADMIN_PASSWORD` | Admin panel | Password for the admin login. Use 8 or more characters. |
| `ADMIN_NAME` | Optional | Name shown in the admin panel. Default is `Admin`. |
| `DEMO_SEED` | Demo only | Leave it unset for a real launch. Set to `1` only for a test database with demo shops, products and users. |

The admin account is created on the first request when `ADMIN_PHONE` is new. Delete the admin row in
Supabase and set new values if you want a new admin password.

## 4. Deploy on Vercel

1. Push this repo to GitHub.
2. In Vercel: **Add New -> Project**, import the repo, and keep the framework preset **Vite**.
   `vercel.json` already sets the build command, output folder and routes:
   - `/api/*` goes to the Node function `api/index.ts`.
   - every other route goes to `index.html` (single page app).
3. Add the environment variables from step 3.
4. Click **Deploy**. Open the live URL and check:
   - `/admin/login` -> log in with `ADMIN_PHONE` and `ADMIN_PASSWORD`.
   - `/customer` -> the Google button appears.
   - `/shop/register` -> Google sign-up, then shop and licence photo upload.

## 5. Deploy on Render

`render.yaml` describes the service.

1. In Render: **New -> Blueprint**, pick the repo, and apply. Or create a **Web Service** with:
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
   - Health check path: `/api/auth/config`
2. Add the same environment variables from step 3.
3. Deploy and open the Render URL. Add that URL to the Google **Authorized JavaScript origins**.

The Render server runs `dist-server/server.mjs`, which serves the API and the built `dist/` folder.
Set `PORT` only if Render does not provide it.

## 6. After a code change

```bash
npm run typecheck
npm run build
```

Push the change. Vercel and Render rebuild and deploy automatically.

## Local run

Use a free Supabase project for the database, or run the local test check with the in-process
PostgreSQL engine (PGlite):

```bash
npm install
npm run build
node scripts/pg-smoke.mjs
```

Full local app with demo data (PGlite, no cloud account):

```bash
USE_PGLITE=1 DEMO_SEED=1 PORT=3000 npm start
```

Full local app with real Supabase: copy `.env.example` values into your shell environment
(or a private `.env` that you load yourself) and run `npm run build && npm start`.
