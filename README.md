# Sir Jay JAMB Services

Static website + serverless admin panel built for **Vercel**.

- `index.html` — public website (settings and tutorial packages load from the API).
- `admin.html` — admin panel (login, settings, packages, enquiries).
- `api/` — Vercel serverless functions (Node.js) with cookie-based admin auth.
- `api/_lib/store.js` — persistent storage adapter (Upstash Redis / Vercel KV, Vercel Blob, or local JSON file).

Everything the admin changes (general settings, prices/packages, payment settings, contact details, FAQs, footer) is saved on the server and reflected on the public website. Enquiries submitted on the website are saved on the server and appear in the admin panel on any device.

## Features

- Server-side admin authentication (signed HttpOnly cookie, no password in client code).
- Persistent settings, tutorial packages and enquiries stored in a serverless database.
- Website loads live settings + packages from `/api/settings`.
- Enquiry forms save to `/api/enquiries` (and still open WhatsApp as before).
- Admin can add/edit/delete packages, mark enquiries as replied, delete or clear enquiries.
- Secure Paystack public key, currency, payment toggle and reference prefix controlled from the admin panel.
- Website traffic & activity analytics in the admin panel:
  - Online visitors right now (heartbeat-based, 5-minute window), pageviews/visits today, interactions today, totals.
  - Last 7 days pageviews/visits chart, top pages, and recent activity feed (page views, WhatsApp/Telegram/email clicks, payment button clicks, enquiries).
  - Anonymous only: uses a random session ID in the browser session, no IP addresses or personal data are stored.

## Local development

```bash
npm install
npm run dev
```

Open:

- Website: http://localhost:3000/
- Admin: http://localhost:3000/admin.html

In local development, data is stored in `data/store.json` (created automatically on first save). Default admin password is the original one in `api/_lib/defaults.js` unless you create a `.env` with `ADMIN_PASSWORD`.

Optional `.env` for local testing:

```bash
ADMIN_PASSWORD=your-strong-password
ADMIN_SESSION_SECRET=some-long-random-secret
```

## Deploying to Vercel

### 1. Push the code to GitHub and import in Vercel

Or run from this folder:

```bash
npx vercel --prod
```

No build step is required; Vercel serves the static HTML files and deploys the `api/` folder as serverless functions.

### 2. Add persistent storage (required in production)

Vercel's serverless filesystem is temporary, so you must connect a storage service. Choose **one**:

**Option A — Upstash Redis / Vercel KV (recommended)**

1. Open your Vercel project → **Storage** → **Create Database** → choose **Upstash Redis** (free tier is enough).
2. Connect it to the project.
3. Vercel automatically adds `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL` + `KV_REST_API_TOKEN`). Both naming styles are supported.
4. Redeploy if Vercel asks you to.

**Option B — Vercel Blob**

1. Open your Vercel project → **Storage** → create a **Blob** store.
2. Connect it to the project. Vercel adds `BLOB_READ_WRITE_TOKEN`.
3. Redeploy.

The code uses this order automatically: Upstash/KV → Vercel Blob → local file (local dev only).

### 3. Set environment variables

In Vercel → Project → **Settings** → **Environment Variables**:

| Variable | Required | Purpose |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Strongly recommended | Password for `/admin.html`. If not set, the old default password from the source code is used. |
| `ADMIN_SESSION_SECRET` | Recommended | Secret used to sign admin session cookies (a long random string). Defaults to `ADMIN_PASSWORD`. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Option A | Added automatically when you connect Upstash Redis / Vercel KV. |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | Option A | Alternative names added by some KV integrations. |
| `BLOB_READ_WRITE_TOKEN` | Option B | Added automatically when you connect Vercel Blob. |

After changing env vars, **redeploy** the project.

### 4. Open the admin panel

Go to `https://your-project.vercel.app/admin.html` (or `/admin`), log in with `ADMIN_PASSWORD`, save settings/packages, then refresh the website — the changes come from the server and work across all devices/browsers.

## API overview

| Route | Method | Auth | Description |
| --- | --- | --- | --- |
| `/api/settings` | `GET` | Public | Returns `{ settings, packages }` for the website. |
| `/api/settings` | `PUT` | Admin | Save a settings section: `{ type: 'general' \| 'payment' \| 'contact' \| 'content', data }`. |
| `/api/packages` | `GET` | Public | List packages. |
| `/api/packages` | `POST` / `PUT` / `DELETE` | Admin | Add, edit or delete a package (`DELETE /api/packages?id=...`). |
| `/api/enquiries` | `POST` | Public | Create an enquiry from the website forms. |
| `/api/enquiries` | `GET` | Admin | List all enquiries. |
| `/api/enquiries` | `PATCH` | Admin | Update status: `{ id, status: 'replied' \| 'pending' }`. |
| `/api/enquiries` | `DELETE` | Admin | Delete one (`?id=...`) or clear all (`?all=true`). |
| `/api/analytics` | `POST` | Public | Track a website event: `{ type: 'pageview' \| 'heartbeat' \| 'click' \| 'enquiry', sessionId, path, ... }`. |
| `/api/analytics` | `GET` | Admin | Traffic summary: totals, today, online now, last 7 days, top pages, recent activity. |
| `/api/auth` | `GET` | Public | Session check: `{ authenticated }`. |
| `/api/auth` | `POST` | Public | Login/logout: `{ action: 'login', password }` or `{ action: 'logout' }`. |

## Notes

- The admin **Promo Price** field stays in sync with the first priced tutorial package, so both controls update the same package price shown on the website.
- If storage is not configured on Vercel, public pages still load defaults and admin login works, but saving changes returns a clear "storage not configured" message — add Upstash Redis or Vercel Blob and redeploy.
- Analytics are stored under a separate document/key (`sirjay:analytics:v1` / `sirjay/analytics.json`) from settings & enquiries, so pageview tracking works without affecting site settings. Analytics tracking fails silently on the public site if storage is unavailable.
- To change the default password fallback for local development, edit `DEFAULT_ADMIN_PASSWORD` in `api/_lib/defaults.js`, or simply set `ADMIN_PASSWORD` in `.env` / Vercel.
