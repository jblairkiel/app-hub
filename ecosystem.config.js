module.exports = {
  apps: [
    {
      name: 'app-hub',
      script: 'server/index.js',
      cwd: '/var/www/app-hub',
      instances: 1,
      autorestart: true,
      watch: false,
      env_production: {
        NODE_ENV: 'production',
        PORT: 3002,
        HEALTH_CHECK_INTERVAL_MS: 60000,
      },
    },
  ],
};
