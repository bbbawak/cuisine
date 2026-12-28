// One command for each kind of Chloe test: node scripts/chloe-test.mjs unit|integration|missions|security|performance|e2e|all
// Results go to test-results/chloe-<kind>.json. The exit code is 0 only when every part passed.
import { execFile, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const kind = process.argv[2] || 'all';
const files = readdirSync('backend/test').filter((name) => name.endsWith('.test.js')).sort();
const source = (name) => readFileSync('backend/test/' + name, 'utf8');
const missions = ['chloe-missions.test.js'];
const security = ['accounts', 'order-security', 'private-media-storage', 'safety', 'search-access', 'studio-account-authority', 'staging-isolation', 'durable-reel-scoped-auth'].map((name) => name + '.test.js');
const integration = files.filter((name) => /\bspawn\(|startApi|openDatabase\(|tempDatabase/.test(source(name)) && !missions.includes(name) && !security.includes(name));
const unit = files.filter((name) => ![...integration, ...missions, ...security].includes(name));
// Keys are blanked so no test can reach a real store, map or voice service.
const env = { ...process.env, ...Object.fromEntries(['MEALME_API_KEY', 'KROGER_CLIENT_ID', 'KROGER_CLIENT_SECRET', 'GOOGLE_PLACES_API_KEY', 'INSTACART_API_KEY', 'CHLOE_ORDERS_ENABLED'].map((name) => [name, ''])) };
mkdirSync('test-results', { recursive: true });

const run = (command, args, options = {}) => new Promise((resolve) => {
  const child = spawn(command, args, { stdio: options.quiet ? ['ignore', 'ignore', 'inherit'] : 'inherit', env, ...options });
  child.on('error', () => resolve(1));
  child.on('exit', (code) => resolve(code ?? 1));
});
// Mocha loads files written for Node's own test tool but never counts their tests, so a failure there would go unseen.
const usesNodeTest = (name) => /from ['"]node:test['"]/.test(source(name));
const nodeTest = (name) => new Promise((resolve) => {
  execFile(process.execPath, ['--import', './test/test-env.js', '--test', '--test-reporter=tap', 'test/' + name], { cwd: 'backend', env, maxBuffer: 50e6 }, (error, stdout) => {
    const count = (word) => Number(stdout.match(new RegExp('^# ' + word + ' (\\d+)$', 'm'))?.[1] || 0);
    const row = { passed: count('pass'), failed: count('fail') + count('cancelled'), skipped: count('skipped') + count('todo') };
    if ((error || !row.passed) && !row.failed) row.failed = 1;
    const failures = [...stdout.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((match) => ({ test: name + ': ' + match[1], error: 'Run: node --test backend/test/' + name }));
    resolve({ name, row, failures: row.failed && !failures.length ? [{ test: name, error: 'No test finished' }] : failures });
  });
});
async function mocha(label, all, parts) {
  const names = all.filter((name) => !usesNodeTest(name)), nodeFiles = all.filter(usesNodeTest);
  // Slow or timing-sensitive files run by themselves after the others.
  const alone = names.filter((name) => name === 'title-recall.test.js'), rest = names.filter((name) => !alone.includes(name));
  const groups = Array.from({ length: parts }, (_, part) => rest.filter((_, index) => index % parts === part)).filter((group) => group.length);
  const one = async (group, index) => {
    const output = 'test-results/.part-' + label + '-' + index + '.json';
    rmSync(output, { force: true });
    const code = await run('node_modules/.bin/mocha', ['--require', './test/test-env.js', '--timeout', '10000', '--exit', '--reporter', 'json', '--reporter-option', 'output=../' + output, ...group.map((name) => 'test/' + name)], { cwd: 'backend', quiet: true });
    try { const result = JSON.parse(readFileSync(output, 'utf8')); rmSync(output); return { code, ...result }; }
    catch { return { code: code || 1, stats: { passes: 0, failures: 1, pending: 0 }, tests: [], failures: [{ fullTitle: 'A test part stopped before it could report', err: {} }], passes: [] }; }
  };
  const results = await Promise.all(groups.map(one));
  if (alone.length) results.push(await one(alone, 'alone'));
  const byFile = {}, nodeResults = [];
  for (let index = 0; index < nodeFiles.length; index += 4) nodeResults.push(...await Promise.all(nodeFiles.slice(index, index + 4).map(nodeTest)));
  for (const result of nodeResults) byFile[result.name] = result.row;
  const nodeSum = (name) => nodeResults.reduce((total, result) => total + result.row[name], 0);
  for (const result of results) for (const test of result.tests) {
    const row = byFile[test.file.split('/').pop()] ||= { passed: 0, failed: 0, skipped: 0 };
    row[test.err?.message ? 'failed' : result.pending?.some((item) => item.fullTitle === test.fullTitle) ? 'skipped' : 'passed'] += 1;
  }
  const sum = (name) => results.reduce((total, result) => total + result.stats[name], 0);
  const report = { kind: label, ranAt: new Date().toISOString(), passed: sum('passes') + nodeSum('passed'), failed: sum('failures') + nodeSum('failed'), skipped: sum('pending') + nodeSum('skipped'), byFile, failures: [...nodeResults.flatMap((result) => result.failures), ...results.flatMap((result) => result.failures.map((test) => ({ test: test.fullTitle, error: String(test.err?.message || '').slice(0, 400) })))] };
  // A file that ran no test is a failure, not a pass.
  for (const name of all.filter((file) => !byFile[file])) { report.failed += 1; report.failures.push({ test: name, error: 'This file ran no tests' }); }
  // A crash after the last test still counts as a failure.
  const ok = report.failed === 0 && results.every((result) => result.code === 0);
  writeFileSync('test-results/chloe-' + label + '.json', JSON.stringify({ ...report, ok }, null, 2) + '\n');
  console.log((ok ? 'PASS ' : 'FAIL ') + label + ': ' + report.passed + ' passed, ' + report.failed + ' failed, ' + report.skipped + ' skipped');
  for (const failure of report.failures) console.log('  - ' + failure.test + ': ' + failure.error);
  return ok ? 0 : 1;
}
async function e2e() {
  const output = 'test-results/chloe-e2e-raw.json';
  rmSync(output, { force: true });
  const code = await run('npx', ['playwright', 'test', 'chloe-actions', 'chloe-requests', '--reporter=json'], { cwd: 'e2e', env: { ...env, PLAYWRIGHT_JSON_OUTPUT_NAME: '../' + output } });
  let stats = {};
  try { stats = JSON.parse(readFileSync(output, 'utf8')).stats; rmSync(output); } catch { /* reported as a failure below */ }
  const ok = code === 0 && stats.unexpected === 0;
  writeFileSync('test-results/chloe-e2e.json', JSON.stringify({ kind: 'e2e', ranAt: new Date().toISOString(), environment: 'desktop Chrome at phone size, local test server', passed: stats.expected || 0, failed: stats.unexpected ?? 1, flaky: stats.flaky || 0, skipped: stats.skipped || 0, ok }, null, 2) + '\n');
  console.log((ok ? 'PASS ' : 'FAIL ') + 'e2e: ' + JSON.stringify(stats));
  return ok ? 0 : 1;
}
const kinds = {
  unit: () => mocha('unit', unit, 4),
  integration: () => mocha('integration', integration, 2),
  security: () => mocha('security', security, 1),
  missions: () => mocha('mission-tests', missions, 1),
  performance: () => run('node', ['scripts/chloe-load-test.mjs']),
  e2e,
};
let failed = 0;
if (kind === 'all') {
  failed += await kinds.unit();
  failed += (await Promise.all([kinds.integration(), kinds.security(), kinds.missions()])).reduce((sum, code) => sum + code, 0);
  // Speed and browser checks run alone so other tests don't slow them down.
  failed += await kinds.performance() ? 1 : 0;
  failed += await kinds.e2e();
} else if (kinds[kind]) failed = await kinds[kind]();
else { console.error('Choose one of: ' + Object.keys(kinds).join(', ') + ', all'); failed = 1; }
process.exit(failed ? 1 : 0);
