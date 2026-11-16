import { defineConfig } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Staging run: the production web bundle (web-build) served by scripts/serve-web.cjs against an isolated local API.
// The API gets a fresh data folder and a fake model key, so no test touches real accounts and no test spends money.
// The existing journeys in ./tests expect the API on 5577 and the web app on 19006.
const root = path.resolve(__dirname, '..');
// Playwright evaluates this file again in every worker. Sharing one folder through the environment stops it
// leaving a new copy of the data behind for each evaluation (279 folders after one run before this change).
const data = (process.env.CUISINE_STAGING_DATA ||= fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-staging-')));
for (const name of ['image-library.json', 'generated-recipes.json']) {
  const from = path.join(root, 'backend', name);
  if (fs.existsSync(from)) fs.copyFileSync(from, path.join(data, name));
}
const apiPort = 5577;
const webPort = Number(process.env.CUISINE_WEB_PORT || 19006);
const origin = `http://localhost:${webPort}`;
const browser = process.env.CUISINE_BROWSER_PATH ? { launchOptions: { executablePath: process.env.CUISINE_BROWSER_PATH } } : { channel: 'chrome' as const };

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['json', { outputFile: 'staging-results.json' }], ['html', { open: 'never', outputFolder: 'report-staging' }]],
  outputDir: 'test-results-staging',
  use: { baseURL: origin, ...browser, screenshot: 'on', trace: 'retain-on-failure' },
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: 'tablet', use: { viewport: { width: 820, height: 1180 }, hasTouch: true } },
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: [
    {
      command: 'node index.js',
      cwd: path.join(root, 'backend'),
      port: apiPort,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        NODE_ENV: 'e2e', PORT: String(apiPort), DATABASE_URL: '', CUISINE_DATABASE: '1', CUISINE_DB_DIR: path.join(data, 'db'),
        CUISINE_IMPORT_DIR: data, DATA_DIR: data, VIDEO_DIR: path.join(data, 'videos'), OPENAI_API_KEY: '', ALLOWED_ORIGINS: origin,
        CUISINE_RATE_LIMIT_SCALE: '1000',
      },
    },
    {
      command: 'node scripts/serve-web.cjs',
      cwd: root,
      port: webPort,
      reuseExistingServer: false,
      env: { PORT: String(webPort), CUISINE_PREVIEW_API_URL: `http://localhost:${apiPort}` },
    },
  ],
});
