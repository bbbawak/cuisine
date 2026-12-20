// Agreement among independent sources. This is not a like, a vote, a rating, or a kitchen test.
// A title in the URL register is a pointer. It becomes evidence only when that record already has a usable recipe.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { sameDish } from './recipe-pipeline.js';
import { cuisinePlace } from './world.js';

export const AGREEMENT_RULES = { minSources: 3, commonRatio: 2 / 3 };

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const structuredPath = process.env.CUISINE_SOURCE_EVIDENCE || path.join(root, 'backend/data/source-evidence.json');
const runtimePath = path.join(root, 'backend/.runtime/indexed-evidence.json');

function fold(value) {
  return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function canonicalSourceUrl(raw) {
  try {
    const url = new URL(String(raw || ''));
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
    url.hash = '';
    url.hostname = url.hostname.replace(/^www\./, '');
    for (const name of [...url.searchParams.keys()]) {
      if (/^utm_|^(?:fbclid|gclid)$/i.test(name)) url.searchParams.delete(name);
    }
    url.searchParams.sort();
    return url.href;
  } catch {
    return '';
  }
}

function placeName(value) {
  return cuisinePlace(value)?.name || String(value || '').trim();
}

function actionsOf(record) {
  return (record.actions || record.steps || [])
    .map((step) => String(typeof step === 'string' ? step : step?.action || '').trim())
    .filter((step) => step && step.length <= 80);
}

export function usableSourceRecord(record) {
  const ingredients = (record?.ingredients || []).filter((item) => item?.name);
  const servings = Number(record?.servings || record?.yield);
  return Boolean(record?.title && record?.url && ingredients.length >= 2 && actionsOf(record).length >= 2 && servings > 0);
}

function groupId(record) {
  if (record.originGroup) return `group:${fold(record.originGroup)}`;
  if (record.syndicationOf) return `group:${canonicalSourceUrl(record.syndicationOf) || fold(record.syndicationOf)}`;
  const url = canonicalSourceUrl(record.url);
  return url ? `url:${url}` : '';
}

function ingredientName(item) {
  return fold(item?.name);
}

function roleOf(item, record) {
  const name = ingredientName(item);
  if ((record.defining || []).some((label) => fold(label) === name)) return 'defining';
  const role = fold(item.role);
  if (['optional', 'garnish', 'substitution', 'defining', 'required'].includes(role)) return role;
  return 'required';
}

function matchesRequest(record, dish, region) {
  const names = [record.title, ...(record.aliases || [])];
  if (!names.some((name) => sameDish(dish, name))) return false;
  if (!region) return true;
  const asked = fold(placeName(region));
  const got = fold(placeName(record.region || record.country || record.cuisine || ''));
  return Boolean(asked && got && asked === got);
}

function clusterKey(record) {
  const defining = (record.ingredients || [])
    .filter((item) => roleOf(item, record) === 'defining')
    .map(ingredientName)
    .filter(Boolean)
    .sort();
  return JSON.stringify([fold(placeName(record.region || record.country || '')), fold(record.technique || ''), defining]);
}

function perServing(item, servings) {
  const amount = Number(String(item.amount || '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(amount) || amount <= 0 || !item.unit || !(servings > 0)) return null;
  return { unit: fold(item.unit), value: amount / servings };
}

export function agreeSources(records = [], { dish = '', region = '', method = '', rules = AGREEMENT_RULES } = {}) {
  const empty = {
    supported: false,
    conflict: false,
    versions: [],
    support: 'none',
    webSearch: true,
    agreement: null,
    sources: [],
  };
  const usable = [];
  const seen = new Map();
  for (const record of records) {
    if (!usableSourceRecord(record) || !matchesRequest(record, dish, region)) continue;
    const id = groupId(record);
    if (!id) continue;
    const current = seen.get(id);
    if (!current || (record.ingredients || []).length > (current.ingredients || []).length) seen.set(id, record);
  }
  for (const record of seen.values()) usable.push(record);
  if (!usable.length) return empty;

  const clusters = new Map();
  for (const record of usable) {
    const key = clusterKey(record);
    const list = clusters.get(key) || [];
    list.push(record);
    clusters.set(key, list);
  }
  const versionOf = (list) => {
    const sample = list[0];
    const tradition = placeName(sample.region || sample.country || '');
    const technique = String(sample.technique || '').trim();
    const label = [tradition, technique].filter(Boolean).join(' · ') || sample.title;
    return { label, name: tradition || technique || sample.title, cuisine: tradition };
  };
  let selected;
  let selection = '';
  let alternatives = [];
  if (clusters.size > 1) {
    const ranked = [...clusters.values()].sort((left, right) => right.length - left.length || versionOf(left).label.localeCompare(versionOf(right).label));
    const asked = fold(method);
    const chosen = asked ? ranked.find((list) => fold(list[0].technique) === asked || fold(versionOf(list).label).includes(asked)) : null;
    if (chosen) {
      selected = chosen;
      selection = `Cuisine used ${versionOf(chosen).label} because that is the version requested.`;
    } else if (ranked[0].length > ranked[1].length) {
      selected = ranked[0];
      alternatives = ranked.slice(1).map(versionOf);
      selection = `Cuisine selected ${versionOf(ranked[0]).label}. ${ranked[0].length} independent sources use that method. ${ranked[1].length} use ${versionOf(ranked[1]).label}.`;
    } else {
      return { ...empty, webSearch: false, conflict: true, versions: ranked.map(versionOf) };
    }
  } else {
    selected = [...clusters.values()][0];
  }
  const denominator = selected.length;
  const counts = new Map();
  for (const record of selected) {
    const seenNames = new Set();
    for (const item of record.ingredients || []) {
      const name = ingredientName(item);
      if (!name || seenNames.has(name)) continue;
      seenNames.add(name);
      const role = roleOf(item, record);
      const row = counts.get(name) || { name: item.name, count: 0, roles: [], amounts: [] };
      row.count += 1;
      row.roles.push(role);
      const scaled = perServing(item, Number(record.servings || record.yield));
      if (scaled) row.amounts.push(scaled);
      counts.set(name, row);
    }
  }
  const support = denominator >= rules.minSources ? 'agreement' : 'source-backed';
  const common = [];
  const disagreements = [];
  for (const row of counts.values()) {
    const garnish = row.roles.every((role) => role === 'garnish' || role === 'substitution');
    const share = row.count / denominator;
    if (garnish) continue;
    if (support === 'agreement' && share + 1e-9 >= rules.commonRatio) common.push({ name: row.name, count: row.count, denominator });
    else if (row.count < denominator) disagreements.push({ name: row.name, count: row.count, denominator });
    const units = [...new Set(row.amounts.map((amount) => amount.unit))];
    if (units.length === 1 && row.amounts.length >= 2) {
      const values = row.amounts.map((amount) => amount.value).sort((a, b) => a - b);
      if (values[0] > 0 && values.at(-1) / values[0] > 2) disagreements.push({ name: row.name, count: row.count, denominator, amounts: 'kept from the anchor' });
    }
  }
  const defining = [...counts.values()]
    .filter((row) => row.roles.includes('defining'))
    .map((row) => row.name);
  const anchor = selected.slice().sort((left, right) => scoreAnchor(right, common, defining) - scoreAnchor(left, common, defining) || String(left.url).localeCompare(String(right.url)))[0];
  const count = denominator;
  const note = support === 'agreement'
    ? `${countLabel(count)} support this version.`
    : `${countLabel(count)} ${count === 1 ? 'is' : 'are'} the source for this version.`;
  const ratings = selected.filter((record) => Number.isFinite(Number(record.rating))).map((record) => ({ url: record.url, rating: Number(record.rating) }));
  const tested = selected.filter((record) => record.tested === true && record.testNote).map((record) => ({ url: record.url, note: String(record.testNote).slice(0, 160) }));
  const agreement = {
    label: support === 'agreement' ? 'Best match across sources' : 'Source-backed recipe',
    note,
    support,
    count,
    ratings: ratings.length ? ratings : 'unknown',
    tested: tested.length ? tested : null,
    common,
    defining,
    disagreements,
    anchor: { url: anchor.url, title: anchor.title, publisher: anchor.publisher || '', author: anchor.author || '' },
    citations: selected.map((record) => ({ url: record.url, title: record.title, publisher: record.publisher || '' })),
    documentedOrigin: [...new Set(selected.map((record) => record.origin).filter(Boolean))],
    originUncertain: new Set(selected.map((record) => record.origin).filter(Boolean)).size > 1,
    versionTradition: placeName(anchor.region || anchor.country || region || ''),
    anchorActions: actionsOf(anchor),
    ingredients: (anchor.ingredients || []).map((item) => item.name).filter(Boolean),
    selection,
    alternatives,
  };
  return {
    supported: true,
    conflict: false,
    versions: [],
    support,
    webSearch: false,
    agreement,
    sources: evidenceSources(selected, dish, agreement),
  };
}

function countLabel(count) {
  const words = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
  const word = words[count] || String(count);
  return `${word} independent ${count === 1 ? 'recipe' : 'recipes'}`;
}

function scoreAnchor(record, common, defining) {
  const names = new Set((record.ingredients || []).map(ingredientName));
  const wanted = common.length ? common.map((item) => fold(item.name)) : defining.map(fold);
  const overlap = wanted.filter((name) => names.has(name)).length;
  return overlap * 10 + actionsOf(record).length;
}

function evidenceSources(records, dish, agreement) {
  return records.map((record) => ({
    kind: 'external',
    adapter: `source:${fold(record.publisher || record.url || 'index').slice(0, 40)}`,
    id: canonicalSourceUrl(record.url) || record.url,
    title: record.title,
    url: record.url,
    license: 'Citation only. Recipe text was not copied.',
    retrievedAt: record.retrievedAt || '',
    claims: {
      aliases: [...new Set([record.title, dish, ...(record.aliases || [])])].filter(Boolean).slice(0, 12),
      description: agreement.note,
      countries: record.origin ? [record.origin] : [],
      ingredients: (record.ingredients || []).map((item) => item.name).filter(Boolean).slice(0, 20),
    },
  }));
}

export function loadStructuredEvidence() {
  return readRecords(structuredPath).concat(process.env.NODE_ENV === 'test' ? [] : readRecords(runtimePath));
}

function readRecords(file) {
  try {
    if (!file || !fs.existsSync(file)) return [];
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(parsed) ? parsed : (parsed.records || []);
  } catch {
    return [];
  }
}

export function indexedSupport({ records = [], leads = [], dish = '', region = '', method = '' } = {}) {
  const decision = agreeSources(records, { dish, region, method });
  const pointers = (leads || [])
    .filter((lead) => lead?.url && (sameDish(dish, lead.title || '') || fold(`${lead.title || ''} ${lead.country || ''}`).includes(fold(dish))))
    .map((lead) => ({
      title: lead.title || '',
      url: lead.url,
      country: lead.country || '',
      rating: null,
      usable: false,
    }));
  return { ...decision, pointers };
}

// Remember a retrieved claim for the next lookup. A fragment without a method stays unusable.
export function rememberIndexedClaims(sources = []) {
  if (process.env.NODE_ENV === 'test') return;
  const fresh = [];
  for (const source of sources) {
    if (!source?.url || source.adapter === 'source-index') continue;
    const ingredients = (source.claims?.ingredients || []).filter(Boolean).slice(0, 20);
    if (!source.title || !ingredients.length) continue;
    fresh.push({
      url: source.url,
      title: source.title || '',
      aliases: source.claims?.aliases || [],
      origin: (source.claims?.countries || [])[0] || '',
      ingredients: ingredients.map((name) => ({ name })),
      usable: false,
    });
  }
  if (!fresh.length) return;
  const current = readRecords(runtimePath).filter((record) => record?.url);
  const byUrl = new Map(current.map((record) => [canonicalSourceUrl(record.url) || record.url, record]));
  for (const record of fresh) byUrl.set(canonicalSourceUrl(record.url) || record.url, record);
  const next = [...byUrl.values()].slice(-200);
  fs.mkdirSync(path.dirname(runtimePath), { recursive: true });
  fs.writeFileSync(runtimePath, JSON.stringify(next));
}

// The model may explain a recipe. The application decides whether a change is allowed.
// A defining ingredient from the anchor stays. Step order stays. An edit marked unsupported is refused.
export function auditAnchorDraft(recipe, agreement) {
  if (!agreement) return [];
  const problems = [];
  const blob = fold([recipe?.title, ...(recipe?.ingredients || []).map((item) => item.name), ...(recipe?.steps || [])].join(' '));
  for (const name of agreement.defining || []) {
    const needle = fold(name);
    if (needle && !blob.includes(needle)) problems.push(`The anchor treats ${name} as defining, and the draft leaves it out.`);
  }
  let last = -1;
  const steps = (recipe?.steps || []).join('\n').toLowerCase();
  for (const action of agreement.anchorActions || []) {
    const token = String(action).toLowerCase().split(' ').find((word) => word.length > 4);
    if (!token) continue;
    const at = steps.indexOf(token);
    if (at < 0) continue;
    if (at < last) problems.push(`The step order moves "${action}" ahead of an earlier anchor step.`);
    last = at;
  }
  const allowed = new Set((agreement.citations || []).map((item) => item.url));
  for (const edit of recipe?.edits || []) {
    if (edit?.supported === false) problems.push(`The draft changes ${edit.field || 'the recipe'} without support from the sources.`);
    if (edit?.sourceId && allowed.size && !allowed.has(edit.sourceId)) problems.push('An edit cites a source the application did not retrieve.');
  }
  return problems;
}
