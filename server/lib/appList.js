// Builds the list of apps the hub shows. Three sources, read fresh on every call so a
// change on the server shows up on the next refresh, with no rebuild or restart:
//
//   1. server/data/apps.json   - the list that ships in the image (edit it in the repo).
//   2. APPS_FILE (optional)    - a file on the server that adds to or overrides the list
//                                above, matched by `id`. Missing file = nothing to add.
//   3. NGINX_SITES_DIR (opt.)  - every `server_name` in the nginx sites on the server.
//                                Any host on DISCOVERY_DOMAINS that no entry above
//                                already covers is added as a "New on the server" app.
//
// An entry with `"hidden": true` is never shown. Its url still counts as covered, so it is
// also the way to hide a host that nginx discovery would otherwise add.
const fs = require('fs');
const path = require('path');

const BUNDLED_PATH = path.join(__dirname, '../data/apps.json');
const DISCOVERED_CATEGORY = 'New on the server';

function readJsonList(file, { required }) {
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf-8');
  } catch (err) {
    if (!required && err.code === 'ENOENT') return [];
    throw err;
  }
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error(`${file} must hold a JSON array`);
  return parsed;
}

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function splitList(value) {
  return (value || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

// Pulls every hostname out of the `server_name` lines of an nginx config.
function parseServerNames(text) {
  const names = [];
  const withoutComments = text.replace(/#[^\n]*/g, '');
  const re = /\bserver_name\s+([^;]+);/g;
  let match;
  while ((match = re.exec(withoutComments)) !== null) {
    for (const name of match[1].split(/\s+/)) {
      if (name) names.push(name.toLowerCase());
    }
  }
  return names;
}

// Reads every file in the sites directory (following symlinks, which is how
// sites-enabled usually points at sites-available) and returns the hostnames found.
function discoverHosts(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const hosts = new Set();
  for (const entry of entries) {
    const file = path.join(dir, entry);
    let text;
    try {
      if (!fs.statSync(file).isFile()) continue;
      text = fs.readFileSync(file, 'utf-8');
    } catch {
      continue; // broken symlink or unreadable file: skip it
    }
    for (const name of parseServerNames(text)) hosts.add(name);
  }
  return [...hosts];
}

function isWanted(host, domains, exclude) {
  if (!host || host === '_' || host === 'localhost') return false;
  if (host.includes('*') || host.startsWith('~')) return false; // wildcards and regexes
  if (/^[\d.]+$/.test(host) || host.includes(':')) return false; // bare IPs
  if (exclude.includes(host)) return false;
  if (domains.length === 0) return true;
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
}

function titleFromHost(host, domains) {
  const domain = domains.find((d) => host.endsWith(`.${d}`));
  const label = domain ? host.slice(0, -(domain.length + 1)) : host.split('.')[0];
  return label
    .split(/[.-]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function loadApps(env = process.env) {
  const bundled = readJsonList(env.APPS_BUNDLED_FILE || BUNDLED_PATH, { required: true });
  const local = env.APPS_FILE ? readJsonList(env.APPS_FILE, { required: false }) : [];

  // Local entries override bundled ones with the same id, and add new ones.
  const byId = new Map();
  for (const app of bundled) byId.set(app.id, app);
  for (const app of local) byId.set(app.id, { ...byId.get(app.id), ...app });
  const curated = [...byId.values()];

  const covered = new Set(curated.map((app) => hostOf(app.url)).filter(Boolean));
  const discovered = [];

  if (env.NGINX_SITES_DIR) {
    const domains = splitList(env.DISCOVERY_DOMAINS ?? 'jblairkiel.com');
    const exclude = splitList(env.DISCOVERY_EXCLUDE);
    const hosts = discoverHosts(env.NGINX_SITES_DIR)
      .filter((h) => isWanted(h, domains, exclude))
      .sort();
    for (const host of hosts) {
      // www.example.com and example.com are the same site; keep one.
      const bare = host.startsWith('www.') ? host.slice(4) : host;
      if (covered.has(host) || covered.has(bare) || covered.has(`www.${bare}`)) continue;
      covered.add(host);
      discovered.push({
        id: `nginx-${host}`,
        name: titleFromHost(bare, domains),
        url: `https://${host}`,
        description: 'Found in nginx on the server. Add it to apps.json to give it a name and description.',
        category: DISCOVERED_CATEGORY,
        icon: '🆕',
        discovered: true,
      });
    }
  }

  return [...curated.filter((app) => !app.hidden), ...discovered];
}

module.exports = { loadApps, parseServerNames, discoverHosts, DISCOVERED_CATEGORY };
