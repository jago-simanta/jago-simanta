# JAGO SIMANTA (জাগো সীমান্ত)

**সত্যের সন্ধানে, মানুষের পাশে।**

## বাংলায় সহজ করে

জাগো সীমান্ত হলো সীমান্ত অঞ্চলের মানুষের জন্য একটি খবর ও সামাজিক প্ল্যাটফর্ম।
এখানে খবর পড়া, পোস্ট করা, ছবি ও ভিডিও দেখা এবং মানুষের সঙ্গে যোগাযোগের
ব্যবস্থা এক জায়গায় রাখার চেষ্টা করা হয়েছে।

এই প্রকল্পটি আসল কোড দিয়ে তৈরি — কোনো ভুয়া বাটন, ভুয়া আয় বা ভুয়া পেমেন্ট
দেখানো হয় না। যেই সুবিধা চালু করতে বাইরের অ্যাকাউন্ট, ব্যাংক/মোবাইল ব্যাংকিং
বা টাকা লাগবে, সেটা নিচে পরিষ্কার করে লেখা আছে। সেগুলো সেটআপ না করা পর্যন্ত
ওই সুবিধা কাজ করবে না — মিথ্যা করে "চালু আছে" বলা হবে না।

### চালু করতে যা লাগবে

1. কম্পিউটার বা সার্ভারে **Node.js** ইনস্টল থাকতে হবে।
2. এই ফোল্ডারে এসে চালান:

   ```bash
   npm install
   npm run build
   npm start
   ```

3. তারপর ব্রাউজারে খুলুন: `http://localhost:3000`

প্রথম অ্যাডমিন অ্যাকাউন্ট তৈরি করতে `.env.example` ফাইলটি কপি করে `.env`
নামে রাখুন এবং সেখানে `ADMIN_EMAIL` ও `ADMIN_PASSWORD` নিজের মতো করে বসান।
আসল পাসওয়ার্ড বা গোপন চাবি কখনো কারো সঙ্গে শেয়ার করবেন না, আর `.env`
ফাইলটি প্রকাশ্যে আপলোড করবেন না।

### ব্যাকআপ (তথ্য হারানো থেকে বাঁচতে)

সব তথ্য একটি SQLite ফাইলে থাকে। ব্যাকআপ নিতে সার্ভার বন্ধ করে ওই ফাইলটি
কপি করে নিরাপদ জায়গায় রাখলেই হবে। বিস্তারিত নিচে ইংরেজি অংশে আছে।

---

## English — Technical Documentation

JAGO SIMANTA is a Bengali news and social platform for border-region
communities. It is built with real, runnable source code. There are no fake
buttons, no fake earnings, and no fake payments: features that need an
external account or money stay clearly marked as **configuration required**
until the owner sets them up.

### Stack

| Layer    | Technology |
|----------|------------|
| Frontend | React + TypeScript, built with Vite |
| Backend  | Node.js with **zero runtime dependencies** — only built-in `node:http` and `node:sqlite` |
| Database | SQLite locally (single file); `db/schema.postgres.sql` provided for PostgreSQL |
| Tests    | Smoke tests via `npm test` |

Because the backend uses only Node.js built-ins, there is nothing extra to
install for the server itself; `npm install` mainly fetches the frontend
build tooling (React, TypeScript, Vite).

> **Node.js version:** `node:sqlite` is a recent built-in module, so use a
> current LTS release of Node.js (22 or newer recommended). Older Node
> versions will fail to start the server.

### Install and run

```bash
npm install     # install dependencies
npm run build   # build the frontend into static files
npm start       # serve frontend + API together
```

`npm start` serves both the built frontend and the API from one Node.js
process on `PORT` (default **3000**), so locally the site is at
`http://localhost:3000`.

### Development

```bash
npm run dev
```

This starts the Vite dev server for the frontend with hot reload. Note:
the API is served by the Node.js backend, so for full functionality during
development the backend must also be running (for example `npm start` in a
second terminal, or as configured in the project's dev script / Vite proxy).
If API calls fail in dev mode, check that the backend process is up and that
the frontend is pointed at the right API port.

### Tests

```bash
npm test
```

Runs the smoke tests, which verify the server starts and the core API
responds. Smoke tests are a basic sanity check, not full coverage — always
also test the site manually in a browser (ideally on a phone) before
announcing a release.

### Architecture

```
Browser
   │
   ▼
Node.js server (node:http, zero runtime dependencies)
   ├── Serves the built React + TypeScript frontend (static files)
   ├── REST-style API endpoints (JSON)
   └── SQLite database via node:sqlite  (single file, see DB_PATH)
```

- **Frontend** (`src/`): React + TypeScript single-page app, bundled by Vite
  into static files at build time.
- **Backend** (`server/`): a single Node.js process using only built-in
  modules. It serves the static frontend and the API on the same port, so
  no separate web server or reverse proxy is required for a basic deployment.
- **Database**: SQLite file locally for zero-setup running and easy backup.
  For a larger deployment, `db/schema.postgres.sql` contains the equivalent
  schema for PostgreSQL. Switching to PostgreSQL is a deliberate migration
  step (data export/import and connection configuration), not an automatic
  toggle — plan and test it before relying on it in production.
- **Uploads**: user-uploaded media is stored on disk (see the `uploads/`
  directory). Back it up together with the database file, and note that some
  free hosting tiers wipe local disk on restart/redeploy (see Deployment).

### Environment variables

Copy `.env.example` to `.env` and fill in your own values. Never commit a
real `.env` file or share real secrets.

| Variable | Required | Purpose |
|----------|----------|---------|
| `PORT` | No (default `3000`) | Port the server listens on. Most hosts set this automatically — do not hard-code it in production. |
| `DB_PATH` | No | Path to the SQLite database file. Point it at a persistent disk location in production. |
| `ADMIN_EMAIL` | For first run | Email used to seed the first admin account. |
| `ADMIN_PASSWORD` | For first run | Password for the first admin account seed. Use a strong, unique password; change it after first login if the app allows, and remove/rotate the seed value afterwards. |
| `SESSION_SECRET` | No | Reserved for future use. Sessions are currently random tokens stored server-side in the database (revocable on logout/password change). |
| `GEMINI_API_KEY` | Optional | Enables AI features backed by Google Gemini. Without it, those features are unavailable — the rest of the site still runs. |
| `STRIPE_SECRET_KEY` | Configuration required | Enables card payments via Stripe. Requires a Stripe account; see below. |
| `BKASH_*` | Configuration required | Enables bKash payments (e.g. `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `BKASH_USERNAME`, `BKASH_PASSWORD`, `BKASH_BASE_URL`). Requires a bKash merchant account; see below. |

### Deployment (honest free options)

This app needs a **Node.js host** — it is not a static-only site. Static-only
hosting (which only serves HTML/CSS/JS files) is **not enough**, because the
API, login, database, and uploads all run in the Node.js server process.

Options, honestly stated:

- **Free tiers of Node-capable platforms** such as Render, Railway, or Fly.io
  can run this app, but free tiers change often: they may sleep when idle
  (slow first load), limit hours/bandwidth, and — importantly — may **not
  provide a persistent disk**, meaning the SQLite file and uploads can be
  lost on restart or redeploy. Check the current terms before relying on any
  free tier, and keep your own backups.
- **A small VPS** (paid, usually a few dollars per month) gives a persistent
  disk, a stable process, and full control. This is the reliable option once
  real users depend on the site.
- **PostgreSQL** (via `db/schema.postgres.sql`) plus object storage for
  uploads is the path for scaling beyond a single server, but managed
  database/storage services usually cost money beyond small free allowances.

Whichever host is chosen: set the environment variables above in the host's
dashboard (not in code), use HTTPS (the host or a reverse proxy should
terminate TLS), and make sure `DB_PATH` and uploads live on persistent
storage.

### Backup

- **SQLite (default):** stop the server (or ensure no writes are happening),
  then simply copy the database file at `DB_PATH` to a safe location. Also
  copy the `uploads/` directory. To restore, put the files back and restart.
  Keep dated copies somewhere off the server itself.
- **PostgreSQL:** use `pg_dump` on a schedule and store the dumps off-server.
- Test a restore at least once — an untested backup is only a hope.

### Security implemented

- Passwords are stored hashed, never in plain text.
- Sessions are random server-side tokens stored in the database; no secret is hard-coded
  in the source, and `.env.example` contains only placeholders.
- Admin access is seeded from `ADMIN_EMAIL` / `ADMIN_PASSWORD` environment
  variables rather than a default password baked into the code — there is no
  public default admin login.
- The backend has zero runtime dependencies, which keeps the supply-chain
  attack surface small; still, keep Node.js itself updated.
- User input reaching the database goes through parameterized queries
  (`node:sqlite` prepared statements), not string-built SQL.

Operational responsibilities that remain with the owner: strong unique
passwords, HTTPS in production, regular
backups, keeping Node.js and build dependencies updated, and never pasting
passwords, tokens, or API keys into chat or public places. Delete temporary
tokens after use.

### What needs external accounts or money

These are **not** included free in the code and cannot be switched on by the
code alone:

- **Payments (Stripe):** a Stripe account, business verification, and a bank
  account for payouts. Stripe availability and requirements vary by country.
- **Payments (bKash):** a bKash merchant account with its own approval/KYC
  process before live credentials (`BKASH_*`) are issued.
- **Creator payouts / monetization:** a payout destination (bank account or
  mobile banking) plus identity verification (KYC) with the payment
  provider. Until that exists, no real money can be paid out to anyone.
- **AI features:** a Google Gemini API key (`GEMINI_API_KEY`). Free quotas
  exist but are limited and can change; heavier use is paid.
- **Domain and reliable hosting:** a custom domain costs money yearly, and
  dependable always-on hosting with persistent storage generally means a
  paid plan or VPS (see Deployment).

### Honest limits

- **No fake earnings or payments.** Balances, payouts, and payment buttons
  only reflect real provider activity. If a payment provider is not
  configured, the feature says so instead of pretending to work.
- **No guaranteed income.** This software does not create revenue by itself;
  monetization depends on audience, content, provider approval, and policy
  compliance.
- **Single-server design.** SQLite + local uploads are simple and cheap, and
  right for starting out, but they are not built for very large traffic.
  PostgreSQL and object storage are the documented next step, not a switch
  already flipped.
- **Free tiers can change or disappear.** Hosting, AI quotas, and payment
  terms are controlled by those providers, not by this project.
- **You own your data and your backups.** If the database file is lost and
  no backup exists, the data is gone — back up regularly.

---

*JAGO SIMANTA — জাগো সীমান্ত — সত্যের সন্ধানে, মানুষের পাশে।*

> Note: if `ADMIN_EMAIL`/`ADMIN_PASSWORD` are not set, the **first registered user** automatically becomes admin. Register your own account first, before sharing the link.
