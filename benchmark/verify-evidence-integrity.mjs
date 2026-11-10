// Independent integrity audit of ground-truth/evidence.v1.json.
// It does not trust the stored status. It re-reads each Wikipedia introduction, keeps the text as a checkpoint,
// and decides per dish whether the page actually supports the claim made for it.
//
// Usage: node verify-evidence-integrity.mjs [--refetch]
//   --refetch  ignore the extract checkpoint and read every page again
// Exit code: 0 only when the run completed AND nothing needs manual review or mismatches; 2 incomplete; 3 completed with issues.
// Network: English Wikipedia MediaWiki API only. No key, no cost. Checkpoints and outputs are written atomically.
import { writeFileSync, existsSync, readFileSync, renameSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { ROOT, loadCountries, loadDishes } from './lib/ground-truth.mjs';
import { pageKind, namesThisDish, countryNamed } from './lib/page-judge.mjs';

const OUT = path.join(ROOT, 'results', 'evidence-integrity');
mkdirSync(OUT, { recursive: true });
const checkpointFile = path.join(OUT, 'extracts.checkpoint.json');
const resultFile = path.join(OUT, 'result.json');
const atomicWrite = (file, text) => { const tmp = `${file}.${process.pid}.tmp`; writeFileSync(tmp, text); renameSync(tmp, file); };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const fold = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hasWord = (haystack, word) => new RegExp(`(^| )${escapeRe(fold(word))}( |$)`).test(haystack);

const countries = loadCountries();
const dishes = loadDishes();
const evidence = JSON.parse(readFileSync(path.join(ROOT, 'ground-truth', 'evidence.v1.json'), 'utf8'));
const stored = evidence.checked;
const refetch = process.argv.includes('--refetch');
const loaded = !refetch && existsSync(checkpointFile) ? JSON.parse(readFileSync(checkpointFile, 'utf8')) : {};
// A checkpointed read is only reused when it was made for the same Wikipedia title the dish points at now.
const extracts = Object.fromEntries(dishes.filter((dish) => loaded[dish.id]?.asked === dish.wikipedia).map((dish) => [dish.id, loaded[dish.id]]));

const UA = 'cuisine-benchmark/1.0 (evidence integrity audit; batched, rate-limited)';
async function fetchBatch(titles) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=extracts|pageprops&exintro=1&explaintext=1&exlimit=${titles.length}&ppprop=disambiguation&titles=${encodeURIComponent(titles.join('|'))}`;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const response = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(30000) }).catch(() => null);
    if (response?.ok) { try { return await response.json(); } catch { /* retry */ } }
    const asked = Number(response?.headers?.get('retry-after')) || 0;
    const wait = response?.status === 429 ? Math.max(asked * 1000, 45000 * (attempt + 1)) : 3000 * (attempt + 1);
    console.error(`batch retry ${attempt + 1} (${response?.status || 'network'}), waiting ${wait / 1000}s`);
    await sleep(wait);
  }
  return null;
}

// ---- Live read (checkpointed per batch) ----
const pending = dishes.filter((dish) => !extracts[dish.id]);
console.error(`reading ${pending.length} of ${dishes.length} pages (${dishes.length - pending.length} from checkpoint)`);
for (let at = 0; at < pending.length; at += 20) {
  const batch = pending.slice(at, at + 20);
  const data = await fetchBatch(batch.map((dish) => dish.wikipedia));
  if (!data) { console.error('giving up on a batch; progress saved'); break; }
  const normalized = new Map((data.query?.normalized || []).map((item) => [item.from, item.to]));
  const redirects = new Map((data.query?.redirects || []).map((item) => [item.from, item.to]));
  const byTitle = new Map(Object.values(data.query?.pages || {}).map((page) => [page.title, page]));
  for (const dish of batch) {
    const first = normalized.get(dish.wikipedia) || dish.wikipedia;
    const title = redirects.get(first) || first;
    const page = byTitle.get(title);
    extracts[dish.id] = !page || 'missing' in page
      ? { found: false, asked: dish.wikipedia }
      : { found: true, asked: dish.wikipedia, title: page.title, disambiguation: Boolean(page.pageprops && 'disambiguation' in page.pageprops), redirected: title !== first || first !== dish.wikipedia, intro: page.extract || '', readAt: new Date().toISOString().slice(0, 10) };
  }
  atomicWrite(checkpointFile, JSON.stringify(extracts));
  await sleep(1500);
}
const complete = dishes.every((dish) => extracts[dish.id]);

// ---- Judge ----
const sharedByPage = new Map();
for (const dish of dishes) {
  const key = fold(extracts[dish.id]?.title || dish.wikipedia);
  sharedByPage.set(key, [...(sharedByPage.get(key) || []), dish.id]);
}

const results = {};
for (const dish of dishes) {
  const x = extracts[dish.id];
  const row = stored[dish.id];
  const flags = [];
  const record = { id: dish.id, name: dish.name, storedStatus: row?.status || null, storedTier: dish.evidenceTier };
  if (!row) { results[dish.id] = { ...record, verdict: 'missing-evidence', flags: ['no stored evidence record'] }; continue; }
  if (!x) { results[dish.id] = { ...record, verdict: 'not-read', flags: ['live read did not complete'] }; continue; }

  // Recompute the status from the live page with the shared judge, not from the stored file.
  const intro = x.intro || '';
  const raw = `${x.title || ''} ${intro}`;
  const kind = x.found && !x.disambiguation ? pageKind(intro) : null;
  const named = kind?.food ? namesThisDish({ names: [dish.name, ...dish.aliases, ...dish.taggedAliases.map((a) => a.text)], title: x.title, intro }) : null;
  const liveConfirmed = [];
  const countryHits = {};
  if (named) {
    for (const code of dish.countries) {
      const hits = [countries[code].name, ...countries[code].demonyms].filter((word) => countryNamed(raw, word));
      if (hits.length) { liveConfirmed.push(code); countryHits[code] = hits; }
    }
  }
  const liveStatus = !x.found ? 'not-found' : x.disambiguation ? 'disambiguation' : !kind.food ? 'wrong-page' : !named ? 'identity-unconfirmed' : liveConfirmed.length ? 'source-checked' : 'page-exists-country-unconfirmed';
  Object.assign(record, { liveStatus, liveTitle: x.title || null, liveConfirmed, countryHits, nameFoundInIntro: named, firstSentence: kind?.sentence?.slice(0, 200) || null });

  if (liveStatus !== row.status) flags.push(`status-mismatch: stored ${row.status}, live ${liveStatus}`);
  if (JSON.stringify([...(row.confirmedCountries || [])].sort()) !== JSON.stringify([...liveConfirmed].sort())) flags.push(`country-set-differs: stored [${row.confirmedCountries}] live [${liveConfirmed}]`);
  if (row.confirmedCountries?.some((code) => !dish.countries.includes(code))) flags.push('stored country not asserted for this dish');
  if (row.status !== 'source-checked' && row.confirmedCountries?.length) flags.push('stored status is not A but carries countries');

  if (named) {
    // Several dishes resting on one page is not an error in the page, but it asks whether they are really separate dishes.
    const share = sharedByPage.get(fold(x.title));
    if (share.length > 1) flags.push(`shared-page: ${share.join(', ')} all point at "${x.title}"`);
    // A page whose title is neither the dish nor an alias is a redirect to a broader or different subject. Show it to a reviewer.
    if (fold(x.title) !== fold(dish.name) && !dish.aliases.map(fold).includes(fold(x.title))) record.redirectedTo = x.title;
    // Quote the sentence that supports the first confirmed country so a reviewer can read it.
    if (liveConfirmed.length) {
      const word = countryHits[liveConfirmed[0]][0].normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const plain = intro.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const match = new RegExp(escapeRe(word), 'i').exec(plain);
      if (match) record.quote = plain.slice(Math.max(0, match.index - 70), match.index + word.length + 70).replace(/\s+/g, ' ');
    }
  }

  const failedKinds = new Set(['not-found', 'disambiguation', 'wrong-page', 'identity-unconfirmed']);
  record.flags = flags;
  record.verdict = flags.some((flag) => flag.startsWith('status-mismatch') || flag.startsWith('stored ') || flag.startsWith('country-set')) ? 'mismatch'
    : failedKinds.has(liveStatus) ? 'no-usable-evidence'
    : flags.length ? 'manual-review'
    : liveStatus === 'source-checked' ? 'verified-A' : 'verified-B-identity-only';
  results[dish.id] = record;
}

const tally = {};
for (const row of Object.values(results)) tally[row.verdict] = (tally[row.verdict] || 0) + 1;
const flagKinds = {};
for (const row of Object.values(results)) for (const flag of row.flags) { const k = flag.split(':')[0]; flagKinds[k] = (flagKinds[k] || 0) + 1; }
const byStoredTier = {};
for (const row of Object.values(results)) { const k = `${row.storedTier}/${row.verdict}`; byStoredTier[k] = (byStoredTier[k] || 0) + 1; }
const summary = {
  complete,
  dishes: dishes.length,
  storedRecords: Object.keys(stored).length,
  liveRead: Object.keys(extracts).length,
  missingEvidence: tally['missing-evidence'] || 0,
  notRead: tally['not-read'] || 0,
  tally,
  flagKinds,
  byStoredTier,
  generatedAt: new Date().toISOString(),
  evidenceCheckedAt: evidence.checkedAt,
};
atomicWrite(resultFile, JSON.stringify({ summary, results }, null, 1));
console.log(JSON.stringify(summary, null, 2));
const issues = (tally.mismatch || 0) + (tally['manual-review'] || 0) + (tally['missing-evidence'] || 0) + (tally['not-read'] || 0) + (tally['no-usable-evidence'] || 0);
process.exit(!complete ? 2 : issues ? 3 : 0);
