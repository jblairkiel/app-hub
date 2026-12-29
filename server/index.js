require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const { router: appsRouter } = require('./routes/apps');
const { loadApps } = require('./lib/appList');
const { startHealthChecks } = require('./lib/healthCheck');

const app = express();
const PORT = process.env.PORT || 3002;
const HEALTH_CHECK_INTERVAL_MS = Number(process.env.HEALTH_CHECK_INTERVAL_MS) || 60_000;

app.use(cors());
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', version: process.env.APP_VERSION || 'dev' });
});
app.use('/api/apps', appsRouter);

if (process.env.NODE_ENV === 'production') {
  const clientDist = path.join(__dirname, '../client/dist');
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

startHealthChecks(() => {
  try {
    return loadApps();
  } catch {
    return [];
  }
}, HEALTH_CHECK_INTERVAL_MS);

app.listen(PORT, () => {
  console.log(`App Hub server listening on port ${PORT}`);
});
