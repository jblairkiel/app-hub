# App Hub

A lightweight portal listing every app on `*.jblairkiel.com`, served at `apps.jblairkiel.com`. Apps are organized by category, searchable, and shown with a live online/offline status badge.

## Stack

| Layer | Tech |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS |
| Backend | Node.js, Express |
| Data | A single JSON file (`server/data/apps.json`) — no database |
| Process manager | PM2 (production) |
| CI/CD | GitHub Actions → DigitalOcean via SSH |

There's no database and no auth — this is intentionally the lightest version of the pattern used by [`capshaw_dashboard`](../capshaw_dashboard). The backend's only job is to serve `apps.json` merged with live health-check status.

---

## Adding an app to the portal

Edit [`server/data/apps.json`](server/data/apps.json) and add an entry:

```json
{
  "id": "my-app",
  "name": "My App",
  "url": "https://my-app.jblairkiel.com",
  "description": "One sentence describing what it does.",
  "category": "Utilities",
  "icon": "🛠️"
}
```

- `id` must be unique — it's used to key the health-check cache.
- `category` groups apps on the page; new category names just work, no code changes needed.
- `icon` is any emoji (or leave it out for a default 🔗).

In production the server re-reads `apps.json` on every API request, so an edit takes effect immediately — no restart required. Locally, just save the file and refresh the page.

---

## How live status works

`server/lib/healthCheck.js` pings every app's URL on an interval (default 60s, set via `HEALTH_CHECK_INTERVAL_MS`) with a 5s timeout, and caches `online`/`offline` per app id in memory. The frontend polls `/api/apps` every 30s so badges update without a page reload. There's no persistence for status — a server restart just means a brief "Checking…" state until the first check completes.

---

## Local Development

### Prerequisites

- Node.js 20+

### Setup

```bash
npm run install:all
cp .env.example .env
```

### Run

```bash
npm run dev
```

This starts both servers concurrently:
- **Express API** on `http://localhost:3002`
- **Vite dev server** on `http://localhost:5173` (proxies `/api` → 3002)

Open `http://localhost:5173` in your browser.

---

## Tests

```bash
npm test
```

Server tests live in `server/tests/` (Jest + supertest).

---

## Project Structure

```
app-hub/
├── client/                  # Vite + React frontend
│   └── src/
│       ├── App.jsx           # Fetches /api/apps, search + grouping
│       └── components/       # AppCard, CategorySection, SearchBar, StatusBadge
├── server/
│   ├── index.js              # Express entry point
│   ├── lib/
│   │   └── healthCheck.js    # Periodic up/down checks, in-memory cache
│   ├── routes/
│   │   └── apps.js           # GET /api/apps — apps.json + live status
│   ├── data/
│   │   └── apps.json         # <-- edit this to add/remove apps
│   └── tests/
├── ecosystem.config.js       # PM2 production config
├── .github/workflows/
│   └── ci-cd.yml             # Test + deploy pipeline
└── package.json
```

---

## Production Deployment

### First-time server setup

These steps only need to be done once on the DigitalOcean droplet (same droplet as your other `*.jblairkiel.com` apps).

```bash
sudo mkdir -p /var/www/app-hub
sudo chown $USER /var/www/app-hub
git clone git@github.com:jblairkiel/app-hub.git /var/www/app-hub
cd /var/www/app-hub

npm ci --omit=dev
cd client && npm ci && npm run build && cd ..

echo "NODE_ENV=production" > .env
echo "PORT=3002" >> .env
echo "HEALTH_CHECK_INTERVAL_MS=60000" >> .env

pm2 start ecosystem.config.js --env production
pm2 save
```

**nginx config** (`/etc/nginx/sites-available/app-hub`):

```nginx
server {
    server_name apps.jblairkiel.com;

    location / {
        proxy_pass http://localhost:3002;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/app-hub /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# SSL
sudo certbot --nginx -d apps.jblairkiel.com
```

### CI/CD (automatic deploys)

Every push to `main` triggers the GitHub Actions pipeline:

1. **Test job** — runs Jest (server) on Node 20
2. **Deploy job** (only on `main` push, only if tests pass) — SSHs into the droplet and runs:
   - `git pull origin main`
   - `npm ci --omit=dev`
   - `cd client && npm ci && npm run build`
   - `pm2 restart ecosystem.config.js --env production`

#### Required GitHub Secrets

| Secret | Value |
|---|---|
| `DO_HOST` | Droplet IP or hostname |
| `DO_USER` | SSH username |
| `DO_SSH_KEY` | Full private key content (ed25519 recommended) |

If you already set these up for `capshaw_dashboard`, the same key/secrets work here as long as it has access to `/var/www/app-hub` on the same droplet.

### Manual deploy (emergency)

```bash
ssh user@your-droplet
cd /var/www/app-hub
git pull origin main
npm ci --omit=dev
cd client && npm ci && npm run build && cd ..
pm2 restart app-hub
```

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `PORT` | No | API port (default `3002`) |
| `HEALTH_CHECK_INTERVAL_MS` | No | How often to ping each app, in ms (default `60000`) |
| `NODE_ENV` | Production only | Set to `production` to serve the React build |
