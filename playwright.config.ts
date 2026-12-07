import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env['PORT'] ?? 4173);
const baseURL = `http://127.0.0.1:${port}`;
const launchOptions = {
  channel: process.env['PLAYWRIGHT_CHANNEL'] || 'chrome',
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: { baseURL, trace: 'retain-on-failure', launchOptions },
  projects: [
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'], launchOptions },
    },
    {
      name: 'desktop-chromium',
      use: { browserName: 'chromium', viewport: { width: 1280, height: 900 }, launchOptions },
    },
  ],
  webServer: {
    command: `npm run build && PORT=${port} npm run serve:preview`,
    url: baseURL,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
