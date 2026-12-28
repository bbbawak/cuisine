import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Every outside service is blanked, so a test server cannot reach a real account even when backend/.env has keys.
const NO_SERVICES = Object.fromEntries(['MEALME_API_KEY', 'MEALME_CHECKOUT_PREVIEW_ENABLED', 'MEALME_DISCOVERY_ENABLED', 'CHLOE_ORDERS_ENABLED', 'KROGER_CLIENT_ID', 'KROGER_CLIENT_SECRET', 'GOOGLE_PLACES_API_KEY', 'INSTACART_API_KEY', 'ELEVENLABS_API_KEY', 'DATABASE_URL'].map((name) => [name, '']));

/** Starts the real API on a free port with an empty temporary database. */
export async function startApi(env = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-api-test-'));
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  const base = 'http://127.0.0.1:' + port;
  const server = spawn(process.execPath, ['index.js'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)), stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...NO_SERVICES, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', DATA_DIR: directory, CUISINE_DB_DIR: path.join(directory, 'db'), CUISINE_DATABASE: '1', CUISINE_STARTUP_SYNC: 'skip', OPENAI_API_KEY: 'fixture-key', OPENAI_BASE_URL: 'http://127.0.0.1:9/v1', ...env },
  });
  let log = '';
  server.stdout.on('data', (chunk) => { log += chunk; });
  server.stderr.on('data', (chunk) => { log += chunk; });
  const stop = async () => {
    if (server.exitCode === null && server.signalCode === null) { const closed = once(server, 'exit'); server.kill(); await closed; }
    fs.rmSync(directory, { recursive: true, force: true });
  };
  const call = async (method, route, { token, body, headers } = {}) => {
    const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers }, ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }) });
    return { status: response.status, headers: response.headers, body: await response.json().catch(() => ({})) };
  };
  let people = 0;
  const signUp = async () => {
    const out = await call('POST', '/api/accounts/register', { body: { name: 'Test Cook', username: 'cook' + (people += 1) + Date.now().toString(36), password: 'kitchen-test-123' } });
    if (!out.body.sessionToken) throw new Error('Sign-up failed: ' + JSON.stringify(out.body));
    return { token: out.body.sessionToken, id: out.body.account.id };
  };
  for (let attempt = 0; attempt < 900; attempt += 1) {
    if (server.exitCode !== null) throw new Error(log);
    try { if ((await fetch(base + '/api/system/health')).ok) return { base, call, signUp, stop, log: () => log }; } catch { /* still starting */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await stop();
  throw new Error('The test API did not start.\n' + log.slice(-800));
}
