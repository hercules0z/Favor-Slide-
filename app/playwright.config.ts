import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 30_000,
  workers: 3,
  use: {
    baseURL: 'http://localhost:4173',
    // Uses the Chrome already on this computer, the browser version 1 is made for.
    channel: 'chrome',
    viewport: { width: 1280, height: 860 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build && node scripts/serve.mjs 4173',
    url: 'http://localhost:4173',
    // Tests must not depend on the newest release.
    env: { FAVOR_UPDATES: 'off' },
    reuseExistingServer: false,
  },
});
