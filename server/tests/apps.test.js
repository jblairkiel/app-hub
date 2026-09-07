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
