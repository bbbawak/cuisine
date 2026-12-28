// Builds the readiness report from saved test results. It adds nothing by hand to a result: a missing file is "not tested".
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const read = (path) => existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const suites = Object.fromEntries(['unit', 'integration', 'security', 'mission-tests', 'e2e'].map((name) => [name, read('test-results/chloe-' + name + '.json')]));
const performance = read('test-results/chloe-performance.json');
const missions = read('test-results/chloe-missions.json');
const notes = read('scripts/chloe-release-notes.json');
const byFile = Object.assign({}, ...Object.values(suites).map((suite) => suite?.byFile || {}));

const domains = read('scripts/chloe-domains.json').map((domain) => {
  const rows = domain.tests.map((name) => ({ test: 'backend/test/' + name + '.test.js', ...(byFile[name + '.test.js'] || { passed: 0, failed: 0, notRun: true }) }));
  const failed = domain.performance ? !performance?.results.every((row) => row.passed) : rows.some((row) => row.failed);
  const untested = domain.performance ? !performance : rows.some((row) => row.notRun);
  const status = domain.missing ? 'not_implemented' : failed ? 'failed' : untested ? 'not_tested' : domain.gap ? 'passed_with_gap' : 'passed';
  return { id: domain.id, name: domain.name, status, implementation: domain.code, tests: rows, otherEvidence: domain.other || '', gap: domain.gap };
});
const count = (list, status) => list.filter((row) => row.status === status).length;
const total = (name) => Object.values(suites).reduce((sum, suite) => sum + (suite?.[name] || 0), 0);
const changed = git('status', '--porcelain', '--', 'backend', 'shared', 'src', 'scripts', 'package.json', ':!backend/node_modules');
const report = {
  generatedAt: new Date().toISOString(), commit: git('rev-parse', 'HEAD'), branch: git('rev-parse', '--abbrev-ref', 'HEAD'), codeChangedSinceCommit: Boolean(changed),
  buildId: null, environment: 'Local computer. Made-up stores, prices and cards. Nothing was deployed.',
  tests: { passed: total('passed'), failed: total('failed'), skipped: total('skipped'), suites: Object.fromEntries(Object.entries(suites).map(([name, suite]) => [name, suite ? { ranAt: suite.ranAt, passed: suite.passed, failed: suite.failed, skipped: suite.skipped, ok: suite.ok, failures: suite.failures || [] } : 'not tested'])) },
  totals: Object.fromEntries(['passed', 'passed_with_gap', 'failed', 'not_implemented', 'not_tested'].map((status) => [status, count(domains, status)])),
  blocked: notes.blocked.length, domains, missions: missions?.missions || [], performance, otherChecks: notes.otherChecks, security: notes.security, integrations: notes.integrations,
  blockers: notes.blocked, notImplemented: notes.notImplemented, releaseDecision: notes.releaseDecision,
};
writeFileSync('test-results/chloe-qa-report.json', JSON.stringify(report, null, 2) + '\n');

const words = { passed: 'Passed', passed_with_gap: 'Passed, with a gap', failed: 'Failed', not_implemented: 'Not built', not_tested: 'Not tested' };
const cell = (value) => String(value ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const table = (head, rows) => ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|', ...rows.map((row) => '| ' + row.map(cell).join(' | ') + ' |')].join('\n');
const list = (rows) => rows.map((row) => '- ' + row).join('\n');
const page = [
  '# Chloe production readiness',
  '**Decision: ' + notes.releaseDecision.decision + '** ' + notes.releaseDecision.reason,
  'Commit `' + report.commit.slice(0, 8) + '` on `' + report.branch + '`' + (changed ? ', with uncommitted code changes' : '') + ', ' + report.generatedAt.slice(0, 10) + '. Tests ran on one local computer with made-up stores, prices and cards. A pass here does not prove a live provider works.',
  '## Test results',
  table(['Suite', 'Passed', 'Failed', 'Skipped'], Object.entries(suites).map(([name, suite]) => suite ? [name, suite.passed, suite.failed, suite.skipped] : [name, 'Not tested', '', ''])),
  list(notes.otherChecks),
  '## The 30 areas',
  table(['#', 'Area', 'Result', 'What is missing or untested'], domains.map((row) => [row.id, row.name, words[row.status], row.gap || 'Nothing known'])),
  '## The 15 missions',
  table(['#', 'Mission', 'Result', 'What the test does not cover'], report.missions.map((row) => [row.mission, row.title, words[row.status], row.gap || 'Live providers'])),
  '## Speed',
  performance ? table(['Check, 100 at once', 'Slowest 5% start at', 'Limit', 'Failed requests', 'Result'], performance.results.map((row) => [row.name, row.p95Ms + ' ms', row.limitMs + ' ms', row.failed + ' of ' + row.requests, row.passed ? 'Passed' : 'Failed'])) : 'Not tested.',
  performance ? 'First search after the test server started: ' + performance.firstSearchAfterStartMs + ' ms. Not measured: ' + performance.notMeasured.join(', ') + '.' : '',
  '## Security', list(notes.security),
  '## Connected services', table(['Service', 'State'], notes.integrations.map((row) => [row.name, row.state])),
  '## Blocked', list(notes.blocked),
  '## Not built', list(notes.notImplemented),
  '## Related', '[Settings](CHLOE_INTEGRATION_SETUP.md), [running the tests](CHLOE_TESTING.md), [release and undo](CHLOE_DEPLOY_AND_ROLLBACK.md). Full data: `test-results/chloe-qa-report.json`.',
];
writeFileSync('docs/CHLOE_PRODUCTION_READINESS_REPORT.md', page.filter(Boolean).join('\n\n') + '\n');
console.log(notes.releaseDecision.decision, JSON.stringify(report.totals), JSON.stringify({ passed: report.tests.passed, failed: report.tests.failed }));
