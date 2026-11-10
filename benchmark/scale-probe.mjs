// Scale probe for the dish/alias index. It loads SYNTHETIC rows into a throwaway PGlite database and measures
// trigram lookup, prefix lookup and keyset pagination as the table grows.
// Synthetic rows are marked source='synthetic-scale', verified=false. They never enter the real database and never
// count as verified food knowledge. The probe measures index behaviour only.
// usage: node scale-probe.mjs [--rows 200000] [--step 50000]
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const requireFrom = createRequire(path.join(here, '..', 'backend', 'package.json'));
const { PGlite } = await import(pathToFileURL(requireFrom.resolve('@electric-sql/pglite')));
const { pg_trgm } = await import(pathToFileURL(path.join(path.dirname(requireFrom.resolve('@electric-sql/pglite')), 'contrib', 'pg_trgm.js')));

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, item, index, all) => (item.startsWith('--') ? [...acc, [item.slice(2), all[index + 1]]] : acc), []));
const target = Number(args.rows || 200000);
const step = Number(args.step || 50000);
const dir = mkdtempSync(path.join(tmpdir(), 'cuisine-scale-'));
const db = new PGlite(dir, { extensions: { pg_trgm } });
await db.exec(`
create extension if not exists pg_trgm;
create table dish_term(
  id bigserial primary key, dish_id text not null, term text not null, normalized text not null,
  term_kind text not null, country_code text not null, source text not null default 'synthetic-scale', verified boolean not null default false
);
create index dish_term_trgm on dish_term using gin(normalized gin_trgm_ops);
create index dish_term_prefix on dish_term(normalized text_pattern_ops);
create index dish_term_country on dish_term(country_code, normalized, id);
`);

// Pseudo-words built from syllables so trigram selectivity looks like real names, not like repeated strings.
const syllables = ['ka', 'ma', 'to', 'ri', 'su', 'ya', 'ne', 'bo', 'li', 'da', 'ge', 'ho', 'ju', 'pe', 'qu', 'sa', 'ta', 'vi', 'wa', 'xo', 'zi', 'an', 'el', 'on', 'ar'];
const codes = ['CM', 'NG', 'GH', 'GM', 'KE', 'JP', 'IN', 'MX', 'PE', 'FR', 'IT', 'TR', 'ET', 'VN', 'BR', 'ZA', 'EG', 'MA', 'KR', 'TH'];
let seed = 12345;
const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const word = () => Array.from({ length: 2 + Math.floor(rand() * 3) }, () => syllables[Math.floor(rand() * syllables.length)]).join('');
const make = () => `${word()} ${word()}${rand() < 0.3 ? ` ${word()}` : ''}`;

const results = [];
let loaded = 0;
const probeWords = [];
async function insertBatch(count) {
  const values = [];
  for (let i = 0; i < count; i += 1) {
    const name = make();
    if (probeWords.length < 40 && rand() < 0.01) probeWords.push(name);
    values.push(`('d${loaded + i}','${name}','${name}','alias','${codes[Math.floor(rand() * codes.length)]}')`);
  }
  await db.exec(`insert into dish_term(dish_id,term,normalized,term_kind,country_code) values ${values.join(',')}`);
  loaded += count;
}
const time = async (sql, params = []) => { const started = performance.now(); const result = await db.query(sql, params); return { ms: performance.now() - started, rows: result.rows.length }; };
const p = (values, q) => { const sorted = [...values].sort((a, b) => a - b); return Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))].toFixed(1)); };

while (loaded < target) {
  const upto = Math.min(target, loaded + step);
  const buildStarted = performance.now();
  while (loaded < upto) await insertBatch(Math.min(2000, upto - loaded));
  const buildSeconds = Math.round((performance.now() - buildStarted) / 1000);
  await db.exec('analyze dish_term');
  const typo = [];
  const prefix = [];
  const page = [];
  for (let i = 0; i < 40; i += 1) {
    const name = probeWords[i % probeWords.length] || 'kamato';
    const broken = name.length > 5 ? `${name.slice(0, 2)}${name.slice(3)}` : name;
    typo.push((await time('select dish_id, similarity(normalized, $1) s from dish_term where normalized % $1 order by s desc limit 10', [broken])).ms);
    prefix.push((await time("select dish_id from dish_term where normalized like $1 order by normalized limit 10", [`${name.slice(0, 4)}%`])).ms);
    page.push((await time('select id, normalized from dish_term where country_code = $1 and (normalized, id) > ($2, $3) order by normalized, id limit 50', [codes[i % codes.length], name.slice(0, 3), 0])).ms);
  }
  results.push({ rows: loaded, loadSeconds: buildSeconds, typoTrigramP50ms: p(typo, 0.5), typoTrigramP95ms: p(typo, 0.95), prefixP95ms: p(prefix, 0.95), keysetPageP95ms: p(page, 0.95) });
  console.log(JSON.stringify(results.at(-1)));
}
await db.close();
rmSync(dir, { recursive: true, force: true });
console.log(JSON.stringify({ note: 'Synthetic rows. Measures index behaviour in PGlite, not production Postgres, and not verified food knowledge.', results }, null, 1));
