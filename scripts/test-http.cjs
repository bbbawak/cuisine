const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/lib/http.ts'), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const loaded = { exports: {} };
new Function('require', 'module', 'exports', js)(() => ({ getSessionToken: async () => '' }), loaded, loaded.exports);
const { requestJson } = loaded.exports;
const server = http.createServer((req, res) => {
  if (req.url === '/slow') return setTimeout(() => res.end('{}'), 250);
  if (req.url === '/slow-body') { res.writeHead(200, { 'Content-Type': 'application/json' }); res.write('{'); return setTimeout(() => res.end('}'), 250); }
  if (req.url === '/malformed') return res.end('not json');
  if (req.url === '/error') { res.writeHead(503); return res.end(JSON.stringify({ error: 'Service unavailable' })); }
  res.end(JSON.stringify({ ok: true }));
});
(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.deepEqual(await requestJson(base), { ok: true });
    await assert.rejects(requestJson(base + '/error'), /Service unavailable/);
    await assert.rejects(requestJson(base + '/malformed'), /unreadable/);
    await assert.rejects(requestJson(base + '/slow', {}, '', 40), /took too long/);
    await assert.rejects(requestJson(base + '/slow-body', {}, '', 40), /took too long/);
    const abort = new AbortController(); abort.abort();
    await assert.rejects(requestJson(base, { signal: abort.signal }));
    console.log('PASS: HTTP success, server errors, malformed JSON, response timeout, body timeout, caller cancellation.');
  } finally { server.closeAllConnections(); server.close(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
