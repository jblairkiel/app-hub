const TIMEOUT_MS = 5000;

// In-memory cache: appId -> { status: 'online' | 'offline' | 'unknown', lastChecked: string | null }
const statusCache = new Map();

async function checkApp(app) {
  let status = 'offline';
  try {
    const res = await fetch(app.url, {
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = res.ok ? 'online' : 'offline';
  } catch {
    status = 'offline';
  }
  statusCache.set(app.id, { status, lastChecked: new Date().toISOString() });
}

async function checkAll(apps) {
  await Promise.allSettled(apps.map(checkApp));
}

function getStatus(id) {
  return statusCache.get(id) || { status: 'unknown', lastChecked: null };
}

function startHealthChecks(getApps, intervalMs) {
  const run = () => checkAll(getApps());
  run();
  return setInterval(run, intervalMs);
}

module.exports = { checkAll, getStatus, startHealthChecks };
