const express = require('express');
const fs = require('fs');
const path = require('path');
const { getStatus } = require('../lib/healthCheck');

const router = express.Router();
const DATA_PATH = path.join(__dirname, '../data/apps.json');

function loadApps() {
  const raw = fs.readFileSync(DATA_PATH, 'utf-8');
  return JSON.parse(raw);
}

router.get('/', (req, res) => {
  let apps;
  try {
    apps = loadApps();
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load app list' });
  }

  const withStatus = apps.map((app) => ({
    ...app,
    ...getStatus(app.id),
  }));

  res.json(withStatus);
});

module.exports = { router, loadApps };
