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

- **Runtime:** Node.js 20 (ESM)
- **Server:** Express
- **DB:** Neon Postgres (serverless)
- **Hosting:** Render free tier
- **Frontend:** Vanilla HTML/CSS/JS (no build step)

## Structure
