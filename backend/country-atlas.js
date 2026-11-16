// The country page: every dish Cuisine has indexed for a country, then the dishes that discovery documented but nobody has reviewed.
// The two lists are different things and are labelled so. A dish record is not a recipe, and a candidate is not a verified dish.
import { candidatesForCountry, discoveryStatus } from './discovery-store.js';

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
export function decodeAtlasCursor(cursor) {
  if (!cursor) return { phase: 'indexed', n: 0 };
  try {
    const value = JSON.parse(Buffer.from(String(cursor), 'base64url').toString());
    const n = Number(value.n);
    if ((value.phase === 'indexed' || value.phase === 'candidates') && Number.isInteger(n) && n >= 0 && n < 1e6) return { phase: value.phase, n };
  } catch { /* fall through */ }
  return null;
}

export const candidateLabel = (item) => item.review === 'approved' ? 'Reviewed as a dish from this cuisine. No recipe yet.' : 'Listed by Wikipedia as part of this cuisine. Not reviewed. No recipe yet.';

export function presentCandidate(item, code) {
  return {
    kind: 'candidate', id: item.id, name: item.name, description: item.description, countryCodes: item.countries, recipeId: '', recipeCount: 0,
    status: item.review === 'approved' ? 'reviewed' : 'candidate', confidence: item.confidence || 'medium', label: candidateLabel(item),
    association: item.association || 'cuisine-category', originClaimed: false,
    possibleDuplicateOf: item.possibleDuplicateOf || null,
    sources: [{ name: 'Wikipedia', url: item.url, license: item.license || 'CC BY-SA 4.0' }],
    note: item.countryNamedInIntro === false ? `The Wikipedia page does not mention ${code}. It is in the category only.` : '',
  };
}

export async function buildAtlas({ country, cursor, limit = 30, searchWorld, store = { candidatesForCountry, discoveryStatus } }) {
  const position = decodeAtlasCursor(cursor);
  if (!position) return { error: 'That page cursor is not valid.', status: 400 };
  limit = Math.min(50, Math.max(1, Number(limit) || 30));
  const candidates = (await store.candidatesForCountry(country.code)).filter((item) => !item.possibleDuplicateOf || item.review === 'approved');
  const duplicates = (await store.candidatesForCountry(country.code)).filter((item) => item.possibleDuplicateOf && item.review !== 'approved');
  const progress = await store.discoveryStatus(country.code);

  let dishes = [], indexedTotal = null, indexedUsed = 0, emptyPage = false;
  if (position.phase === 'indexed') {
    const found = await searchWorld(`food from ${country.name}`, { limit, offset: position.n, exact: false });
    if (found.place && found.place.code !== country.code) return { error: `Could not resolve ${country.name}.`, status: 503 };
    indexedTotal = Number(found.total || 0);
    dishes = (found.results || []).filter((entry) => entry.kind === 'dish' || entry.kind === 'recipe');
    indexedUsed = position.n + (found.results || []).length;
    emptyPage = !(found.results || []).length;
  } else {
    indexedTotal = null;
  }
  const exhaustedIndexed = position.phase === 'candidates' || (indexedTotal !== null && (indexedUsed >= indexedTotal || emptyPage));
  let next = null;
  if (position.phase === 'indexed' && !exhaustedIndexed) next = { phase: 'indexed', n: indexedUsed };
  const out = dishes.slice();
  if (exhaustedIndexed) {
    const start = position.phase === 'candidates' ? position.n : 0;
    const room = limit - out.length;
    const slice = candidates.slice(start, start + Math.max(room, 0));
    out.push(...slice.map((item) => presentCandidate(item, country.code)));
    if (start + slice.length < candidates.length) next = { phase: 'candidates', n: start + slice.length };
  }
  const run = progress.country;
  return {
    country: { code: country.code, name: country.name },
    results: out,
    nextCursor: next ? encode(next) : null,
    coverage: {
      indexedDishes: position.phase === 'indexed' ? indexedTotal : undefined,
      documentedCandidates: candidates.length,
      possibleDuplicatesHidden: duplicates.length,
      discovery: { status: progress.status, finishedAt: run?.finishedAt || null, pagesRead: run?.pagesRead ?? null, truncated: run?.truncated ?? null, lastError: progress.job?.lastError || '' },
      sourceFamilies: run ? [run.source?.family || 'wikimedia'] : [],
      note: run
        ? 'These are dishes Cuisine has indexed plus dishes that Wikipedia files under this cuisine. Neither is a complete list of what people cook here, and a Wikipedia category records association, not origin.'
        : 'Discovery has not run for this country. The list shows only the dishes Cuisine has indexed, which is not a complete list of what people cook here.',
    },
  };
}
