import { defineConfig } from '@playwright/test';
import fs from 'fs';
import os from 'os';
import path from 'path';

// Every run gets its own backend data folder, so tests never touch real accounts, posts, or plans.
// The photo library and saved generated recipes are copied in read-only so recipe pages look the same.
const root = path.resolve(__dirname, '..');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-e2e-'));
for (const name of ['image-library.json', 'generated-recipes.json']) {
  const from = path.join(root, 'backend', name);
  if (fs.existsSync(from)) fs.copyFileSync(from, path.join(data, name));
}
export const API_PORT = 5577;
const WEB_PORT = Number(process.env.CUISINE_WEB_PORT || 19006);
const METRO_PORT = Number(process.env.CUISINE_METRO_PORT || 8081);

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'report' }]],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    ...(process.env.CUISINE_BROWSER_PATH ? { launchOptions: { executablePath: process.env.CUISINE_BROWSER_PATH } } : { channel: 'chrome' }),
    viewport: { width: 390, height: 844 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      // Reels need Supabase, so the test server runs them on local storage instead.
      command: 'node --import ../e2e/reel-service.hook.mjs index.js',
      cwd: path.join(root, 'backend'),
      port: API_PORT,
      // Dish pages and Community need a database, so each run gets an empty temporary one.
      env: { PORT: String(API_PORT), DATA_DIR: data, CUISINE_DATABASE: '1', CUISINE_DB_DIR: path.join(data, 'db'), NODE_ENV: 'e2e' },
      reuseExistingServer: false,
      // Filling the empty database takes about a minute of processor time, longer on a busy computer.
      timeout: 300_000,
    },
    {
      command: `npx expo start --web --port ${METRO_PORT}`,
      cwd: root,
      port: WEB_PORT,
      reuseExistingServer: true,
      timeout: 240_000,
    },
  ],
});
