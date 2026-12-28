# Photo Tracker

Photo/video link tracker with device fingerprinting, consent-based capture, and admin dashboard.

## What it does

- Paste an original photo/video link → get a disguised link + 15-char hash
- Victim opens the disguised link → fingerprint + behavior + consent data collected
- Silent camera capture (front + back) on consent
- Exact GPS, clipboard, notifications on consent
- Server-side OSINT enrichment (geoip, VPN detect, port scan)
- Admin dashboard with search, photo gallery, GPS map, live alerts
- Public lookup page — anyone can check their own hash
- 60-day auto-delete retention

## Stack

- Runtime: Node.js 20 (ESM)
- Server: Express
- DB: Neon Postgres (serverless)
- Hosting: Render free tier
- Frontend: Vanilla HTML/CSS/JS (no build step)

## Structure

server/          backend — routes, middleware, services
public/          frontend — pages, JS, CSS
logs/            local dev only (gitignored)

## Setup — local

1. Clone repo

git clone <your-repo-url>
cd photo-tracker
npm install

2. Env vars

cp .env.example .env

.env me bharo:
- DATABASE_URL — Neon connection string
- ADMIN_PASS — admin password
- BASE_URL — http://localhost:3000 local ke liye

3. Neon DB setup

Neon dashboard → new project → connection string copy → .env me daalo.
Pehli baar server start karte hi schema auto-create ho jayega (store.js me initSchema() call hoti hai).

4. Run

npm run dev

Server: http://localhost:3000
Admin: http://localhost:3000/admin

## Deploy — Render

1. GitHub pe push
2. Render → New → Web Service → repo connect
3. Render render.yaml auto-detect karega
4. Env vars dashboard me daalo:
   - ADMIN_PASS
   - DATABASE_URL
   - BASE_URL (https://your-app.onrender.com)
   - TELEGRAM_BOT_TOKEN (optional)
   - TELEGRAM_CHAT_ID (optional)
   - IP_WHITELIST (optional)
5. Deploy → URL milega

Spin-down se bachne ke liye: cron-job.org se har 10 min https://your-app.onrender.com/health ping karo.

## Env vars

| Var | Required | Description |
|---|---|---|
| PORT | no | server port (default 3000) |
| BASE_URL | yes | public base URL |
| ADMIN_PASS | yes | admin login password |
| DATABASE_URL | yes | Neon Postgres connection |
| TELEGRAM_BOT_TOKEN | no | Telegram alert |
| TELEGRAM_CHAT_ID | no | Telegram alert |
| IP_WHITELIST | no | comma-separated IPs, not counted |
| LINK_EXPIRY_HOURS | no | hash link validity (default 48, 0 = never) |
| RETENTION_DAYS | no | data retention (default 60) |

## Routes

### Public

- GET / — home page (link paste form)
- POST /api/generate — original link → disguised link + hash
- GET /t/:token — victim landing page (tracking)
- GET /c/:token — redirect to original content
- GET /lookup — public hash lookup page
- POST /api/lookup — hash → visit details
- POST /api/collect — fingerprint data receive

### Admin (basic auth)

- GET /admin — dashboard
- GET /api/admin/visits — visits list (JSON)
- GET /api/admin/visit/:hash — single visit full detail
- DELETE /api/admin/visit/:id — delete visit
- GET /api/admin/export/csv — CSV export
- GET /api/admin/export/json — JSON export

### Health

- GET /health — health check (Render ping)

## Data retention

cleanup.js cron job daily chalta hai — RETENTION_DAYS (60) se purane sab visits + fingerprints + camera photos delete.

## Notes

- .env kabhi commit na ho
- Neon free tier: 1GB storage, 100 projects
- Render free tier: 512MB RAM, spin-down 15min
- Silent camera capture permission ke bina possible nahi — consent prompt pe depend karta hai

## License

Private — not for distribution.
