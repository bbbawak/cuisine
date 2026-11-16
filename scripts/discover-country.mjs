// Runs country dish discovery outside any request. Usage:
//   DATA_DIR=/path node scripts/discover-country.mjs GM CM NG [--force] [--json]
// Each country is one durable job: asking again never duplicates it, a crash is recovered by the next run, and a failure
// is retried with a growing delay. Candidates are written to $DATA_DIR/discovery.json and are NOT published as recipes or verified dishes.
import { countryByCode, dishRecords } from '../shared/world.js';
import { COUNTRY_DEMONYMS } from '../shared/country-demonyms.js';
import { discoverCountry } from '../shared/country-discovery.js';
import { enqueueCountry, runNext, discoveryStatus } from '../backend/discovery-store.js';

const args = process.argv.slice(2);
const codes = args.filter((value) => /^[A-Za-z]{2}$/.test(value)).map((value) => value.toUpperCase());
const force = args.includes('--force');
const json = args.includes('--json');
if (!codes.length) { console.error('Give at least one ISO country code, for example GM CM NG.'); process.exit(64); }

const known = dishRecords().map((dish) => ({ id: dish.id, name: dish.name, aliases: dish.aliases || [] }));
const report = [];
for (const code of codes) {
  const country = countryByCode(code);
  if (!country) { report.push({ code, error: 'unknown country code' }); continue; }
  const queued = await enqueueCountry(code, { force });
  if (!queued.created && queued.reason === 'fresh') { report.push({ code, name: country.name, skipped: 'discovered within 30 days; use --force', status: (await discoveryStatus(code)).country?.counts }); continue; }
  const started = Date.now();
  const outcome = await runNext({ discover: (job) => discoverCountry({ code: job.code, name: country.name, demonyms: COUNTRY_DEMONYMS[job.code] || [], known }) });
  report.push({ code, name: country.name, seconds: Math.round((Date.now() - started) / 1000), ...outcome, job: undefined });
}
console.log(json ? JSON.stringify(report, null, 2) : report.map((row) => `${row.code} ${row.name || ''}: ${row.error || row.skipped || (row.failed ? `FAILED ${row.error}` : `${row.counts.candidates} candidates, ${row.counts.known} already in catalog, ${row.counts.rejected} rejected, ${row.added} new, ${row.seconds}s`)}`).join('\n'));
process.exit(report.some((row) => row.failed || row.error) ? 1 : 0);
