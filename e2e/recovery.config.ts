import { defineConfig } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const root = path.resolve(__dirname, '..');
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-recovery-'));
export default defineConfig({
  testDir: './tests', testMatch: 'live-recovery.spec.ts', workers: 1, timeout: 60000,
  expect: { timeout: 15000 }, reporter: [['list'], ['json', { outputFile: '/tmp/cuisine-recovery-results.json' }]],
  outputDir: '/tmp/cuisine-recovery-artifacts',
  use: { baseURL: 'http://localhost:19046', channel: 'chrome', screenshot: 'on', trace: 'retain-on-failure' },
  webServer: [
    { command: 'node index.js', cwd: path.join(root, 'backend'), port: 5586, reuseExistingServer: false, timeout: 120000,
      env: { PORT: '5586', NODE_ENV: 'e2e', DATABASE_URL: '', CUISINE_DATABASE: '1', CUISINE_DB_DIR: path.join(data, 'db'), DATA_DIR: data, CUISINE_IMPORT_DIR: data, VIDEO_DIR: path.join(data, 'videos'), OPENAI_API_KEY: '', ALLOWED_ORIGINS: 'http://localhost:19046' } },
    { command: 'node scripts/serve-web.cjs', cwd: root, port: 19046, reuseExistingServer: false,
      env: { PORT: '19046', CUISINE_PREVIEW_ROOT: '/tmp/cuisine-recovery-web', CUISINE_PREVIEW_API_URL: 'http://localhost:5586' } },
  ],
});
