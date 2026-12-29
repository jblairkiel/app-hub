const express = require('express');
const request = require('supertest');
const { router: appsRouter } = require('../routes/apps');

function buildApp() {
  const app = express();
  app.use('/api/apps', appsRouter);
  return app;
}

describe('GET /api/apps', () => {
  it('returns the app list with a status field on each entry', async () => {
    const res = await request(buildApp()).get('/api/apps');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);

    for (const app of res.body) {
      expect(app).toHaveProperty('id');
      expect(app).toHaveProperty('name');
      expect(app).toHaveProperty('url');
      expect(app).toHaveProperty('status');
    }
  });
});

describe('POST /api/apps/refresh', () => {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const { resetRefreshCooldown } = require('../routes/apps');
  const realFetch = global.fetch;
  let dir;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'app-hub-refresh-'));
    process.env.APPS_FILE = path.join(dir, 'apps.json');
    global.fetch = jest.fn(async (url) => ({ ok: !String(url).includes('down') }));
    resetRefreshCooldown();
  });

  afterEach(() => {
    delete process.env.APPS_FILE;
    global.fetch = realFetch;
  });

  it('picks up an app added on the server and checks its status right away', async () => {
    fs.writeFileSync(
      process.env.APPS_FILE,
      JSON.stringify([
        { id: 'fresh', name: 'Fresh', url: 'https://fresh.jblairkiel.com', description: 'd', category: 'New' },
        { id: 'down', name: 'Down', url: 'https://down.jblairkiel.com', description: 'd', category: 'New' },
      ])
    );

    const res = await request(buildApp()).post('/api/apps/refresh');

    expect(res.status).toBe(200);
    const byId = Object.fromEntries(res.body.map((a) => [a.id, a]));
    expect(byId.fresh.status).toBe('online');
    expect(byId.down.status).toBe('offline');
    expect(byId['kiel-consulting']).toBeDefined();
  });

  it('does not ping every app again within the cooldown', async () => {
    await request(buildApp()).post('/api/apps/refresh');
    const calls = global.fetch.mock.calls.length;
    await request(buildApp()).post('/api/apps/refresh');
    expect(global.fetch.mock.calls.length).toBe(calls);
  });
});
