// Wins, ties and losses with confidence intervals. Reports objective outcomes and blind human preferences separately.
// usage: node compare/stats.mjs --label first --split dev [--reviews path/to/filled-sheet.jsonl] [--min-reviews 200]
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/ground-truth.mjs';
import { clusterInterval } from '../lib/score.mjs';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, item, index, all) => (item.startsWith('--') ? [...acc, [item.slice(2), all[index + 1] && !all[index + 1].startsWith('--') ? all[index + 1] : 'true']] : acc), []));
const label = args.label || 'baseline';
const split = args.split || 'dev';
const minReviews = Number(args['min-reviews'] || 200);
const dir = path.join(ROOT, 'compare', 'results', label);
const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)) : null);
const pairs = read(path.join(dir, `pairs.${split}.jsonl`));
if (!pairs) { console.log(JSON.stringify({ gate: 'NOT TESTED', reason: 'no pairs file; the OpenAI baseline has not been run' })); process.exit(0); }

const wilson = (wins, n, z = 1.96) => {
  if (!n) return null;
  const p = wins / n;
  const denom = 1 + z * z / n;
  const centre = p + z * z / (2 * n);
  const spread = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [(centre - spread) / denom, (centre + spread) / denom];
};
const tally = (rows, winner) => {
  const w = rows.filter((row) => row.winner === winner).length;
  const l = rows.filter((row) => row.winner && row.winner !== winner && row.winner !== 'tie').length;
  const t = rows.filter((row) => row.winner === 'tie').length;
  const decided = w + l;
  const dishInterval = clusterInterval(rows.filter((row) => row.winner && row.winner !== 'tie'), (row) => row.winner === winner, (row) => row.dish);
  return { wins: w, ties: t, losses: l, winRateExcludingTies: decided ? Number((w / decided).toFixed(4)) : null, wilson95: wilson(w, decided)?.map((v) => Number(v.toFixed(4))) || null, dishClusteredBootstrap95: dishInterval?.map((v) => Number(v.toFixed(4))) || null };
};

const objective = pairs.filter((row) => row.outcome !== 'unscored').map((row) => ({ ...row, winner: row.outcome }));
const out = { label, split, objectiveCorrectness: tally(objective, 'cuisine'), objectiveByCategory: {} };
for (const category of [...new Set(objective.map((row) => row.category))]) out.objectiveByCategory[category] = tally(objective.filter((row) => row.category === category), 'cuisine');

let human = null;
if (args.reviews && existsSync(args.reviews)) {
  const key = JSON.parse(readFileSync(path.join(dir, `review-key.${split}.json`), 'utf8'));
  const dishOf = new Map(pairs.map((row) => [row.id, row.dish]));
  const rows = read(args.reviews).filter((row) => ['A', 'B', 'tie'].includes(String(row.preference).trim())).map((row) => {
    const entry = key[row.pairId];
    const preference = String(row.preference).trim();
    return { dish: dishOf.get(entry.id), winner: preference === 'tie' ? 'tie' : entry[preference] };
  });
  human = { reviewed: rows.length, ...tally(rows, 'cuisine') };
  out.humanBlindPreference = human;
}

const lowerOf = (stat) => (stat?.dishClusteredBootstrap95 || stat?.wilson95 || [null])[0];
let gate = 'NOT TESTED';
let reason = 'no human-reviewed pairs; objective scoring covers identity and constraints only, not recipe quality';
if (human && human.reviewed >= minReviews) {
  const lower = lowerOf(human);
  gate = human.winRateExcludingTies > 0.5 && lower > 0.5 ? 'PASS' : 'FAIL';
  reason = `human win rate excluding ties ${human.winRateExcludingTies}, 95% lower bound ${lower}`;
} else if (human) {
  reason = `only ${human.reviewed} of the required ${minReviews} reviews are filled in`;
}
out.gate = { name: 'Cuisine vs OpenAI model baseline: win rate > 50% excluding ties, with confidence', status: gate, reason };
writeFileSync(path.join(dir, `stats.${split}.json`), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1));
