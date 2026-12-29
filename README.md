# App Hub

A lightweight portal listing every app on `*.jblairkiel.com`, served at `apps.jblairkiel.com`. Apps are organized by category, searchable, and shown with a live online/offline status badge.

## Stack

| Layer | Tech |
|---|---|
| Frontend | React 18, Vite, Tailwind CSS |
| Backend | Node.js, Express |
| Data | JSON files plus the droplet's nginx sites — no database |
| Runtime | One Docker container (image on GHCR), behind nginx |
| CI/CD | GitHub Actions → build and check the image → GHCR → DigitalOcean via SSH |

There's no database and no auth — this is intentionally the lightest version of the pattern used by [`capshaw_dashboard`](../capshaw_dashboard). The backend's only job is to serve the app list merged with live health-check status.

---

## Where the app list comes from

The server builds the list fresh on every page load and every press of **Refresh**, from three places. Nothing needs a rebuild or restart.

1. **[`server/data/apps.json`](server/data/apps.json)** — the list in the repo, baked into the image. Edit it and push; the deploy ships it.
2. **`~/apps/app-hub/data/apps.json` on the droplet** (optional, `APPS_FILE` inside the container). Entries here add to the repo list, or override an entry with the same `id` (only the fields you give change). Add `"hidden": true` to hide one. If the file doesn't exist, nothing changes.
3. **The droplet's nginx sites** (`NGINX_SITES_DIR`). Every `server_name` under `DISCOVERY_DOMAINS` (default `jblairkiel.com`) that no entry above already covers shows up under **New on the server**, with a name made from the subdomain. So a new app appears as soon as its nginx site is enabled. To give it a proper name, description, category and icon, add an entry for its URL to either file; to hide it, add `{ "id": "…", "url": "https://…", "hidden": true }`.

An entry looks like this:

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

- `id` must be unique — it keys the health-check cache and overrides.
- `category` groups apps on the page; new category names just work.
- `icon` is any emoji (or leave it out for a default 🔗).

The page re-fetches the list every 30s. **Refresh** (`POST /api/apps/refresh`) re-reads all three sources and re-checks every app's status straight away; it pings at most once every 10s however often it's pressed.

---

## How live status works

`server/lib/healthCheck.js` pings every app's URL on an interval (default 60s, set via `HEALTH_CHECK_INTERVAL_MS`) with a 5s timeout, and caches `online`/`offline` per app id in memory. The frontend polls `/api/apps` every 30s so badges update without a page reload. There's no persistence for status — a server restart just means a brief "Checking…" state until the first check completes.

---

## Local Development

### Prerequisites

- Node.js 22+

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
│   │   ├── appList.js        # Builds the list: apps.json + server file + nginx
│   │   └── healthCheck.js    # Periodic up/down checks, in-memory cache
│   ├── routes/
│   │   └── apps.js           # GET /api/apps, POST /api/apps/refresh
│   ├── data/
│   │   └── apps.json         # <-- edit this to add/remove apps
│   └── tests/
├── Dockerfile / docker-compose.yml
├── deploy/nginx/app-hub.conf # nginx site for apps.jblairkiel.com
├── .github/workflows/
│   └── ci-cd.yml             # Test, image, deploy pipeline
└── package.json
```

---

## Production Deployment

app-hub runs as a container on the same droplet as capshaw-dashboard, mandate and mhs, listening on `127.0.0.1:3030` (capshaw 3001, mandate 3010, mhs 3020). nginx terminates HTTPS for `apps.jblairkiel.com` and proxies to it.

### CI/CD

Every push to `main`:

1. **Tests and build** — Jest server tests, then a Vite build of the page.
2. **Container image** — builds the image, starts it with a stand-in nginx folder and apps file, checks it reports healthy, serves the page and the list (including a discovered host), and runs as the `node` user. On `main` it's published to `ghcr.io/jblairkiel/app-hub:<sha>` and `:main`.
3. **Deploy** — copies `docker-compose.yml` to `~/apps/app-hub`, pulls the new image, starts it, waits for healthy, and rolls back to the previous image if it isn't. Skipped with a warning until the secrets below exist.

#### Required GitHub Secrets

| Secret | Value |
|---|---|
| `DO_HOST` | Droplet IP or hostname |
| `DO_USER` | SSH username (must be able to run `docker`) |
| `DO_SSH_KEY` | Full private key content |

The same values as in capshaw-dashboard, mandate and mhs work here. No registry token is needed: the deploy job logs the droplet in to GHCR with the workflow's own short-lived `GITHUB_TOKEN` just long enough to pull the image, then logs out.

### Moving over from the PM2 setup (one time)

The container uses port 3030, so it can start while the old PM2 process still serves 3002:

1. Add the three secrets above (if they aren't there already) and merge. Wait for the deploy job to go green.
2. On the droplet, point nginx at the container: in `/etc/nginx/sites-available/app-hub` change `proxy_pass http://localhost:3002;` to `proxy_pass http://127.0.0.1:3030;` (or copy [`deploy/nginx/app-hub.conf`](deploy/nginx/app-hub.conf)), then `sudo nginx -t && sudo systemctl reload nginx`. The existing certbot lines stay.
3. Check https://apps.jblairkiel.com, then stop the old process: `pm2 delete app-hub && pm2 save`. `/var/www/app-hub` is no longer used.

The container mounts `/etc/nginx` read-only to find hosts, and `~/apps/app-hub/data` read-only for the optional apps file.

### Running the image yourself

```bash
docker compose up -d --build     # http://127.0.0.1:3030
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3002` (`3000` in the container) | Port the server listens on |
| `HEALTH_CHECK_INTERVAL_MS` | `60000` | How often to ping each app, in ms |
| `NODE_ENV` | — | `production` serves the React build |
| `APPS_FILE` | unset (`/data/apps.json` in compose) | Optional second apps file that adds, overrides or hides entries |
| `NGINX_SITES_DIR` | unset (`/etc/nginx/sites-enabled` in compose) | Folder of nginx sites to discover hosts from |
| `DISCOVERY_DOMAINS` | `jblairkiel.com` | Comma list of domains whose hosts are discovered |
| `DISCOVERY_EXCLUDE` | unset (`apps.jblairkiel.com,www.jblairkiel.com` in compose) | Comma list of hosts never to add |
| `APPHUB_PORT` | `3030` | Compose only: loopback port nginx proxies to |
