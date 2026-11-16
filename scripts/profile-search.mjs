// CPU-profiles the first (cold) and a later (warm) catalog search inside one process, then prints where the time went.
//   node scripts/profile-search.mjs "lasagna" [--port 5557]
// It starts the API in this process with an empty DATABASE_URL (local embedded database), so stop any other local API first.
// Nothing is written to any remote database.
import inspector from 'node:inspector';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const query = args.find((arg) => !arg.startsWith('--')) || 'lasagna';
const portAt = args.indexOf('--port');
const port = portAt >= 0 ? args[portAt + 1] : '5557';
process.chdir(path.join(root, 'backend'));
process.env.DATABASE_URL = '';
process.env.PORT = port;
process.env.CUISINE_SEARCH_TRACE = '1';

// Outbound calls made by the server (not by this script) are listed, so a wait on another service is visible.
const outbound = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = String(input?.url || input);
  const local = url.startsWith(`http://127.0.0.1:${port}`);
  const began = performance.now();
  try { return await realFetch(input, init); }
  finally { if (!local) outbound.push(`${Math.round(performance.now() - began)} ms ${url.slice(0, 100)}`); }
};
await import(path.join(root, 'backend', 'index.js'));
for (let attempt = 0; attempt < 120; attempt += 1) {
  try { const response = await fetch(`http://127.0.0.1:${port}/api/health`); if (response.status < 500) break; } catch { /* still starting */ }
  await new Promise((resolve) => setTimeout(resolve, 500));
}

const session = new inspector.Session();
session.connect();
const post = (method, params) => new Promise((resolve, reject) => session.post(method, params, (error, result) => (error ? reject(error) : resolve(result))));

async function profiled(label) {
  await post('Profiler.enable');
  await post('Profiler.start');
  const start = performance.now();
  const response = await fetch(`http://127.0.0.1:${port}/api/catalog/search?q=${encodeURIComponent(query)}&limit=12`);
  await response.arrayBuffer();
  const total = performance.now() - start;
  const { profile } = await post('Profiler.stop');
  const self = new Map();
  const byId = new Map(profile.nodes.map((node) => [node.id, node]));
  const deltas = profile.timeDeltas;
  profile.samples.forEach((id, index) => {
    const node = byId.get(id);
    const frame = node.callFrame;
    const where = `${frame.functionName || '(anonymous)'} ${path.relative(root, frame.url.replace('file://', '')) || frame.url}:${frame.lineNumber + 1}`;
    self.set(where, (self.get(where) || 0) + (deltas[index] || 0) / 1000);
  });
  const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([where, ms]) => `${String(Math.round(ms)).padStart(5)} ms  ${where}`);
  console.log(`\n== ${label}: "${query}" ${Math.round(total)} ms, server-timing: ${response.headers.get('server-timing')}`);
  console.log(top.join('\n'));
  console.log(outbound.length ? `outbound calls: ${outbound.splice(0).join(' | ')}` : 'outbound calls: none');
}

await profiled('cold (first request in this process)');
await profiled('warm (second request)');
process.exit(0);
