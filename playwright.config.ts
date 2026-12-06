import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: true,
  reporter: 'list',
  outputDir: './test-results/browser',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.APP_URL ?? 'https://127.0.0.1:8443',
    ignoreHTTPSErrors: true,
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
});
