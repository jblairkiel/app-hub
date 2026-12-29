const express = require('express');
const { loadApps } = require('../lib/appList');
const { checkAll, getStatus } = require('../lib/healthCheck');

const router = express.Router();

// A refresh pings every app, so don't let it run more than once every few seconds.
const REFRESH_COOLDOWN_MS = 10_000;
let lastRefresh = 0;
let refreshInFlight = null;

function withStatus(apps) {
  return apps.map((app) => ({ ...app, ...getStatus(app.id) }));
}

router.get('/', (req, res) => {
  let apps;
  try {
    apps = loadApps();
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load app list' });
  }
  res.json(withStatus(apps));
});

// Re-reads every source (apps.json, the server's own apps file, nginx) and checks each
// app's status right away, so a newly hosted app shows up with a real badge.
router.post('/refresh', async (req, res) => {
  let apps;
  try {
    apps = loadApps();
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load app list' });
  }

  if (refreshInFlight) {
    await refreshInFlight;
  } else if (Date.now() - lastRefresh >= REFRESH_COOLDOWN_MS) {
    lastRefresh = Date.now();
    refreshInFlight = checkAll(apps).finally(() => {
      refreshInFlight = null;
    });
    await refreshInFlight;
  }

  res.json(withStatus(apps));
});

function resetRefreshCooldown() {
  lastRefresh = 0;
}

module.exports = { router, resetRefreshCooldown };
