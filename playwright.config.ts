import { defineConfig, devices } from '@playwright/test';

// PW_CHANNEL=chrome uses the installed Chrome instead of Playwright's own browser.
const channel = process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {};

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: true,
  workers: 4,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://localhost:4322', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...channel } },
    { name: 'mobile', use: { ...devices['Pixel 7'], ...channel } },
  ],
  // Locally the servers are usually already running; in CI they are started here.
  webServer: process.env.CI ? [
    { command: 'pnpm api:build && OAUTH_MOCK=1 DB_PATH=:memory: PORT=8799 node api/dist/server.mjs', port: 8799, reuseExistingServer: true },
    { command: 'pnpm astro preview --port 4322', port: 4322, reuseExistingServer: true },
  ] : undefined,
});
