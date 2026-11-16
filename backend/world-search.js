// Cuisine's one search engine for dishes and recipes worldwide.
//
// Sources, all real records: canonical dishes (cuisine_dishes, from Cuisine's own list and Wikidata, with
// aliases and the countries that cook them) and published recipes (cuisine_recipes: Cuisine kitchen,
// community and AI-assisted). Names-only archive records are not recipes and are left out.
//
// Index: cuisine_search_terms holds one row per name or alias, folded the same way as foldSearch, with a
// trigram index for fuzzy matching and a pattern index for prefixes. cuisine_recipe_dishes links each recipe
// to the canonical dish it cooks, so one dish can list several recipes and regional versions.
//
// Ranking: exact name, alias, prefix, word inside a name, strong fuzzy match, regional variation,
// recipes that use the word as an ingredient. A misspelled word is corrected against the catalog's own words
// and reported as "Did you mean", never swapped silently for an unrelated dish.
import { foldSearch, parseSearchIntent, searchEditDistance } from '../shared/catalog-search.js';
import { classifications } from '../shared/catalog-model.js';
import { catalogDishPage, countryByCode, cuisineNamesFor, dishRecords, matchCountry } from '../shared/world.js';
import { browseCountry } from '../shared/country-browse.js';
import { countryOf } from '../shared/cuisine.js';

export const SEARCH_INDEX_VERSION = '5';
const MEALS = new Set(['breakfast', 'lunch', 'dinner', 'snack', 'dessert']);
const STOP = new Set(['a', 'an', 'and', 'the', 'of', 'with', 'in', 'de', 'la', 'le', 'al', 'el', 'con', 'y', 'e', 'di']);

// The database can be older than the dish list shipped with the app. A country page includes every
// recorded dish for that country, without treating the database count as the size of the cuisine.
function recordedCountryDishes(code, seenNames) {
  return dishRecords()
    .filter((dish) => (dish.countryCodes || []).includes(code) && !seenNames.has(foldSearch(dish.name)) && !(dish.aliases || []).some((alias) => seenNames.has(foldSearch(alias))))
    .map((dish) => ({
      kind: 'dish', id: `dish:${dish.id}`, dishId: dish.id, name: dish.name,
      countries: dish.countries, countryCodes: dish.countryCodes || [], aliases: dish.aliases || [],
      image: dish.image || '', imageCredit: dish.imageCredit || '', imageLabel: dish.imageLabel || '', imageSource: dish.imageSource || '',
      recipeId: dish.recipeId || '', recipeCount: dish.recipeId ? 1 : 0, minutes: null,
      recipeSource: dish.recipeId ? 'Cuisine kitchen' : '', ingredients: [], servings: null,
      kinds: dish.kinds || [], summary: dish.summary || '',
    }));
}

const recipeTerms = (recipe) => [...new Set([recipe.title, ...(recipe.aliases || [])].map((name) => String(name || '').trim()).filter(Boolean))];
const dishTerms = (dish) => [...new Set([dish.name, ...(dish.aliases || [])].map((name) => String(name || '').trim()).filter(Boolean))];
const SOURCE_ORDER = { catalog: 0, community: 1, generated: 2 };
// Same food in another language. These widen a search. They do not create a dish.
const WORD_FAMILY = {
  chicken: ['poulet', 'pollo', 'coq'],
  poulet: ['chicken'],
  pollo: ['chicken'],
  rice: ['nasi', 'arroz', 'riz'],
  nasi: ['rice'],
  arroz: ['rice'],
  soup: ['soupe'],
  soupe: ['soup'],
};
const sourceLabel = (source) => source === 'generated' ? 'AI-assisted' : source === 'community' ? 'Community' : 'Cuisine kitchen';

export function createWorldSearch({ query, transaction }) {
  let words = null; // folded words from every indexed name, bucketed by length, for spelling correction
  let version = 0; // bumped on every index write, so cached answers are never stale
  const cache = new Map();
  const timings = [];

  async function loadWords() {
    if (words) return words;
    // AI-written titles are not a spelling authority: a misspelled AI recipe ("Jellof") must not teach "jellof".
    const rows = (await query(`select t.entity_id, t.normalized from cuisine_search_terms t
      where t.entity_kind = 'dish' or exists(select 1 from cuisine_recipes r where r.id = t.entity_id and r.source <> 'generated')`)).rows;
    const buckets = new Map();
    const all = new Set();
    const uses = new Map();
    for (const row of rows) for (const word of new Set(row.normalized.split(' '))) if (word.length >= 2) {
      uses.set(word, (uses.get(word) || 0) + 1);
      if (all.has(word)) continue;
      all.add(word);
      if (!buckets.has(word.length)) buckets.set(word.length, []);
      buckets.get(word.length).push(word);
    }
    words = { all, buckets, uses };
    return words;
  }

  // Corrects each word the catalog does not know to its nearest catalog word: "jellof" → "jollof".
  // The trigram index proposes a few candidates. A full scan of every dish name is too slow while someone types.
  async function correct(normalized) {
    const { all } = await loadWords();
    let changed = false;
    const fixed = [];
    for (const word of normalized.split(' ').filter(Boolean)) {
      if (word.length < 4 || all.has(word) || /\d/.test(word)) { fixed.push(word); continue; }
      const limit = word.length >= 7 ? 2 : 1;
      const rows = (await query(`select normalized from cuisine_search_terms
        where entity_kind = 'dish' and similarity(normalized, $1) >= 0.34
        order by similarity(normalized, $1) desc limit 12`, [word])).rows;
      let best = '';
      let bestDistance = Infinity;
      for (const row of rows) for (const part of String(row.normalized).split(' ')) {
        if (Math.abs(part.length - word.length) > limit) continue;
        const d = searchEditDistance(word, part);
        if (d < bestDistance || (d === bestDistance && part < best)) { best = part; bestDistance = d; }
      }
      if (!best || bestDistance > limit) fixed.push(word);
      else { changed = true; fixed.push(best); }
    }
    return changed ? fixed.join(' ') : '';
  }

  async function writeRows(tx, rows) {
    for (let start = 0; start < rows.length; start += 400) {
      const chunk = rows.slice(start, start + 400);
      const values = [];
      const params = [];
      chunk.forEach((row, index) => {
        values.push(`($${index * 5 + 1},$${index * 5 + 2},$${index * 5 + 3},$${index * 5 + 4},$${index * 5 + 5})`);
        params.push(...row);
      });
      await tx.query(`insert into cuisine_search_terms(entity_kind,entity_id,term,normalized,term_kind) values ${values.join(',')} on conflict do nothing`, params);
    }
  }

  const rowsForDish = (dish) => dishTerms(dish).map((term, index) => ['dish', dish.id, term, foldSearch(term), index ? 'alias' : 'name']).filter((row) => row[3]);
  const rowsForRecipe = (recipe) => recipeTerms(recipe).map((term, index) => ['recipe', recipe.id, term, foldSearch(term), index ? 'alias' : 'title']).filter((row) => row[3]);

  // A recipe cooks a canonical dish when the dish lists it, or when its title is one of the dish's names.
  async function linkRecipes(tx, recipeIds = null) {
    const scope = recipeIds ? 'and r.id = any($1)' : '';
    const params = recipeIds ? [recipeIds] : [];
    if (recipeIds) await tx.query('delete from cuisine_recipe_dishes where recipe_id = any($1)', params);
    else await tx.query('delete from cuisine_recipe_dishes');
    await tx.query(`insert into cuisine_recipe_dishes(recipe_id,dish_id)
      select distinct r.id, d.id from cuisine_recipes r join cuisine_dishes d on d.recipe_id = r.id
      where r.published and r.source <> 'historical' ${scope}
      on conflict do nothing`, params);
    await tx.query(`insert into cuisine_recipe_dishes(recipe_id,dish_id)
      select distinct rt.entity_id, dt.entity_id from cuisine_search_terms rt
      join cuisine_search_terms dt on dt.entity_kind = 'dish' and dt.normalized = rt.normalized
      join cuisine_recipes r on r.id = rt.entity_id and r.published and r.source <> 'historical'
      where rt.entity_kind = 'recipe' ${recipeIds ? 'and rt.entity_id = any($1)' : ''}
      on conflict do nothing`, params);
    // A regional recipe: "Ghanaian Jollof Rice" or "Senegal jollof" cooks Jollof when the dish is recorded in that country.
    const pairs = (await tx.query(`select distinct rt.entity_id as recipe_id, rt.normalized as title, dt.entity_id as dish_id, dt.normalized as term, d.country_codes
      from cuisine_search_terms rt
      join cuisine_search_terms dt on dt.entity_kind = 'dish' and length(dt.normalized) >= 4 and rt.normalized like '% ' || dt.normalized
      join cuisine_dishes d on d.id = dt.entity_id
      join cuisine_recipes r on r.id = rt.entity_id and r.published and r.source <> 'historical'
      where rt.entity_kind = 'recipe' ${recipeIds ? 'and rt.entity_id = any($1)' : ''}`, params)).rows;
    for (const pair of pairs) {
      const prefix = pair.title.slice(0, pair.title.length - pair.term.length).trim();
      const place = matchCountry(prefix) || matchCountry(countryOf(prefix));
      if (place && (pair.country_codes || []).includes(place.code)) await tx.query('insert into cuisine_recipe_dishes(recipe_id,dish_id) values($1,$2) on conflict do nothing', [pair.recipe_id, pair.dish_id]);
    }
  }

  function changed() { version += 1; words = null; cache.clear(); }

  return {
    // Full rebuild: run once per index version, and by the ingestion pipeline after a large import.
    async rebuild() {
      const dishes = (await query('select doc from cuisine_dishes')).rows.map((row) => row.doc);
      const recipes = (await query("select doc from cuisine_recipes where published and source <> 'historical'")).rows.map((row) => row.doc);
      await transaction(async (tx) => {
        await tx.query('delete from cuisine_search_terms');
        await writeRows(tx, [...dishes.flatMap(rowsForDish), ...recipes.flatMap(rowsForRecipe)]);
        await linkRecipes(tx);
        await tx.query("insert into cuisine_metadata(key,value) values('search_index_version',$1) on conflict(key) do update set value=excluded.value", [SEARCH_INDEX_VERSION]);
      });
      changed();
      return { dishes: dishes.length, recipes: recipes.length };
    },
    async ensure() {
      const current = (await query("select value from cuisine_metadata where key='search_index_version'")).rows[0]?.value;
      const built = current !== SEARCH_INDEX_VERSION ? await this.rebuild() : null;
      await loadWords();
      return built;
    },
    // A canonical dish with every recipe that cooks it, the countries that cook it, and related dishes.
    async dish(id) {
      const dish = (await query('select id, name, countries, country_codes, recipe_id, aliases, image_url, image_credit, meals, source, license, doc from cuisine_dishes where id=$1', [id])).rows[0];
      if (!dish) return catalogDishPage(id);
      const recipeRows = (await query(`select r.doc from cuisine_recipe_dishes l join cuisine_recipes r on r.id = l.recipe_id
        where l.dish_id = $1 and r.published and r.source <> 'historical'`, [id])).rows.map((row) => row.doc)
        .sort((a, b) => (SOURCE_ORDER[a.source] ?? 3) - (SOURCE_ORDER[b.source] ?? 3) || String(a.title).localeCompare(String(b.title)));
      const countries = (dish.country_codes || []).map((code) => ({ code, name: countryByCode(code)?.name || code }));
      // The title a regional recipe would be written under: "Ghanaian Jollof", or "Gambia Jollof" without a demonym.
      const regionalTitle = (country) => { const adjective = (cuisineNamesFor(country.code) || [])[0]; return `${adjective ? adjective[0].toUpperCase() + adjective.slice(1) : country.name} ${dish.name}`; };
      const regional = countries.map((country) => ({ ...country, recipeTitle: regionalTitle(country), recipeIds: recipeRows.filter((recipe) => classifications(recipe).countries.some((name) => foldSearch(name) === foldSearch(country.name)) || (foldSearch(countryOf(recipe.cuisine)) === foldSearch(country.name) || foldSearch(countryOf(recipe.title)) === foldSearch(country.name))).map((recipe) => recipe.id) }));
      const first = (await this.search(dish.name, { limit: 1 }));
      return {
        id: dish.id, name: dish.name, aliases: dish.aliases || [], countries, regional,
        image: dish.image_url || recipeRows[0]?.image || '', imageCredit: dish.image_url ? dish.image_credit : '',
        description: dish.doc?.description || dishRecords().find((item) => item.id === dish.id)?.summary || '', sourceUrl: dish.doc?.sourceUrl || '', source: dish.source, license: dish.license,
        meals: dish.meals || [], recipes: recipeRows.map((recipe) => ({ ...recipe, sourceLabel: sourceLabel(recipe.source) })),
        related: (dish.doc?.related || []).length ? (first.related || []) : [],
      };
    },
    // Incremental updates keep new community and AI recipes searchable the moment they are published.
    async indexRecipe(recipe, published) {
      if (!recipe?.id) return;
      await transaction(async (tx) => {
        await tx.query("delete from cuisine_search_terms where entity_kind='recipe' and entity_id=$1", [recipe.id]);
        if (published && recipe.source !== 'historical') { await writeRows(tx, rowsForRecipe(recipe)); await linkRecipes(tx, [recipe.id]); }
        else await tx.query('delete from cuisine_recipe_dishes where recipe_id=$1', [recipe.id]);
      });
      changed();
    },
    async removeRecipe(id) {
      await query("delete from cuisine_search_terms where entity_kind='recipe' and entity_id=$1", [id]);
      await query('delete from cuisine_recipe_dishes where recipe_id=$1', [id]);
      changed();
    },
    async indexDishes(dishes) {
      if (!dishes?.length) return;
      await transaction(async (tx) => {
        await tx.query("delete from cuisine_search_terms where entity_kind='dish' and entity_id = any($1)", [dishes.map((dish) => dish.id)]);
        await writeRows(tx, dishes.flatMap(rowsForDish));
        await linkRecipes(tx);
      });
      changed();
    },
    stats() {
      const sorted = [...timings].sort((a, b) => a - b);
      const at = (p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : null;
      return { samples: sorted.length, p50: at(0.5), p95: at(0.95), max: sorted.at(-1) ?? null, cached: cache.size };
    },
    async search(raw, options = {}) {
      const started = performance.now();
      const limit = Math.min(50, Math.max(1, Math.floor(Number(options.limit) || 8)));
      const offset = Math.max(0, Math.floor(Number(options.offset) || 0));
      const kind = String(options.kind || '').slice(0, 40);
      const key = JSON.stringify([version, String(raw || '').trim().toLowerCase(), limit, offset, options.exact === true, kind]);
      const hit = cache.get(key);
      if (hit && hit.expires > Date.now()) { timings.push(performance.now() - started); if (timings.length > 500) timings.shift(); return { ...hit.value, cached: true, tookMs: Math.round((performance.now() - started) * 10) / 10 }; }
      const value = await run(String(raw || ''), { limit, offset, exact: options.exact === true, kind });
      cache.set(key, { value, expires: Date.now() + 5 * 60 * 1000 });
      if (cache.size > 800) cache.delete(cache.keys().next().value);
      const took = performance.now() - started;
      timings.push(took); if (timings.length > 500) timings.shift();
      if (took > 200) console.warn(`Slow search ${Math.round(took)} ms for "${String(raw).slice(0, 40)}"`);
      return { ...value, cached: false, tookMs: Math.round(took * 10) / 10 };
    },
  };

  async function run(raw, { limit, offset, exact, kind }) {
    const asked = raw.trim().slice(0, 120);
    const intent = parseSearchIntent({ q: asked });
    let words = foldSearch(intent.q).split(' ').filter(Boolean);
    // A country or its people ("Cameroon", "Cameroonian") narrows to dishes cooked there. A meal word narrows by meal.
    let place = null;
    const wholePlace = words.length <= 2 && (matchCountry(intent.q) || (words.length === 1 && matchCountry(countryOf(intent.q))));
    if (wholePlace) { place = wholePlace; words = []; }
    else for (const word of words) {
      const found = word.length >= 4 && (matchCountry(word) || matchCountry(countryOf(word)));
      if (found) { place = found; words = words.filter((item) => item !== word); break; }
    }
    const allMeals = intent.mealBrowse === 'all';
    const meal = allMeals ? '' : (intent.meal || words.find((word) => MEALS.has(word)) || '');
    if (meal) words = words.filter((word) => word !== meal);
    const placeFiller = new Set(['food', 'foods', 'dish', 'dishes', 'recipe', 'recipes', 'meal', 'meals', 'cuisine', 'cuisines', 'from', 'in', 'of', 'the', 'all', 'some']);
    if (place) words = words.filter((word) => !placeFiller.has(word));
    let text = words.join(' ');
    let corrected = '';
    if (text && !exact) {
      corrected = await correct(text);
      if (corrected) text = corrected;
    }
    if (!text && !place && !meal && !allMeals) return { query: asked, corrected: '', place: null, results: [], related: [], total: 0, nextCursor: null };

    // 1. Candidates from names and aliases, scored by how they match.
    let mealUnrecorded = 0;
    let countryTotal = null;
    const scored = new Map(); // `${kind}:${id}` → { kind, id, score, matched }
    const add = (kind, id, score, matched) => {
      const k = `${kind}:${id}`;
      const old = scored.get(k);
      if (!old || score > old.score) scored.set(k, { kind, id, score, matched });
    };
    if (text) {
      const tokens = text.split(' ');
      const { uses } = await loadWords();
      const genericWord = tokens.length === 1 && (uses.get(text) || 0) >= 8;
      const prefix = !exact && text.length >= 2;
      const fuzzy = text.length >= 4;
      const collect = async (needle, cap) => {
        const rows = (await query(`select entity_kind, entity_id, term, normalized, term_kind,
            case
              when normalized = $1 then 100
              when normalized like $1 || ' %' then 90
              when $2::boolean and normalized like $1 || '%' then 84
              when normalized like '% ' || $1 || ' %' or normalized like '% ' || $1 then 74
              else 0
            end as lexical,
            case when $3::boolean then greatest(similarity($1, normalized), word_similarity($1, normalized)) else 0 end as sim
          from cuisine_search_terms
          where normalized = $1
            or normalized like $1 || ' %'
            or ($2::boolean and char_length($1) >= 2 and normalized like $1 || '%')
            or normalized like '% ' || $1 || ' %'
            or normalized like '% ' || $1
            or ($3::boolean and char_length($1) >= 4 and (normalized % $1 or $1 <% normalized) and similarity($1, normalized) >= 0.42)
          order by lexical desc, sim desc, entity_kind, entity_id, normalized, term_kind
          limit 2000`, [needle, prefix, fuzzy && cap >= 100])).rows;
        for (const row of rows) {
          const fuzzyScore = Number(row.sim) * 70;
          let lexical = Number(row.lexical);
          if (genericWord && lexical > 76 && lexical < 100) lexical = 76;
          const score = Math.min(cap, Math.max(lexical, fuzzyScore)) - (row.term_kind === 'alias' && lexical === 100 ? 4 : 0);
          if (score >= 40) add(row.entity_kind, row.entity_id, score, row.term);
        }
      };
      await collect(text, 100);
      if (tokens.length === 1) for (const word of WORD_FAMILY[text] || []) await collect(word, 58);
      // A food family recorded on the dish ("Rice dishes") brings that dish in after dishes that use the word in their name.
      if (tokens.length <= 2 && text.length >= 3) {
        const family = (await query(`select id from cuisine_dishes where exists (
            select 1 from jsonb_array_elements_text(coalesce(doc->'kinds', '[]'::jsonb)) kind
            where kind ilike '%' || $1 || '%') limit 300`, [text])).rows;
        for (const row of family) add('dish', row.id, 68, '');
      }
      // Recipes that use the word as an ingredient ("chicken", "rice") rank after dishes named for it.
      if (text.length >= 3 && tokens.length <= 2) {
        const ingredientRows = (await query(`select id from cuisine_recipes where published and source <> 'historical'
          and exists(select 1 from unnest(ingredient_names) i where i = $1 or i like $1 || ' %' or i like '% ' || $1 || '%' ) limit 200`, [text])).rows;
        for (const row of ingredientRows) add('recipe', row.id, 40, '');
      }
    }
    if ((meal || allMeals) && !text && !place) {
      const dishRows = (await query(allMeals
        ? `select id from cuisine_dishes where cardinality(meals) > 0 order by (recipe_id <> '') desc, (image_url <> '') desc, name limit 1000`
        : `select id from cuisine_dishes where meals @> $1::text[] order by (recipe_id <> '') desc, (image_url <> '') desc, name limit 1000`, allMeals ? [] : [[meal]])).rows;
      dishRows.forEach((row, index) => add('dish', row.id, 70 - Math.min(20, index / 50), ''));
      const recipeRows = (await query(allMeals
        ? `select id from cuisine_recipes where published and source <> 'historical' and cardinality(meals) > 0 limit 400`
        : `select id from cuisine_recipes where published and source <> 'historical' and meals @> $1::text[] limit 400`, allMeals ? [] : [[meal]])).rows;
      for (const row of recipeRows) add('recipe', row.id, 72, '');
    }
    if (place && !text) {
      const params = [[place.code], [foldSearch(place.name)], meal ? [meal] : []];
      const page = (await query(`with candidates as (
        select 'dish' as kind, id, name as title,
          exists (select 1 from cuisine_recipe_dishes l join cuisine_recipes r on r.id = l.recipe_id
            where l.dish_id = d.id and r.published and r.source <> 'historical' and r.labels && $2::text[]) as has_recipe,
          (image_url <> '') as has_image
        from cuisine_dishes d where country_codes @> $1::text[] and meals @> $3::text[]
        union all
        select 'recipe', id, title_sort, true, false from (
          select distinct on (r.title_sort) r.id, r.title_sort
          from cuisine_recipes r
          where r.published and r.source <> 'historical'
            and r.labels && $2::text[] and r.meals @> $3::text[]
            and not exists (
              select 1 from cuisine_recipe_dishes l join cuisine_dishes d on d.id = l.dish_id
              where l.recipe_id = r.id and d.country_codes @> $1::text[] and d.meals @> $3::text[]
            )
          order by r.title_sort, case r.source when 'catalog' then 0 when 'community' then 1 else 2 end, r.id
        ) unlinked
      )
      select (select count(*)::int from candidates) as total,
        coalesce((select jsonb_agg(to_jsonb(candidates) order by has_recipe desc, has_image desc, title, kind, id) from candidates), '[]'::jsonb) as items`, params)).rows[0];
      countryTotal = Number(page.total);
      for (const row of page.items) add(row.kind, row.id, 70, '');
      if (meal) mealUnrecorded = Number((await query("select count(*)::int as count from cuisine_dishes where country_codes @> $1::text[] and cardinality(meals) = 0", [[place.code]])).rows[0].count);
    }

    // 2. Details for the candidates.
    const dishIds = [...scored.values()].filter((item) => item.kind === 'dish').map((item) => item.id);
    const recipeIds = [...scored.values()].filter((item) => item.kind === 'recipe').map((item) => item.id);
    const links = (await query('select recipe_id, dish_id from cuisine_recipe_dishes where dish_id = any($1) or recipe_id = any($2)', [dishIds, recipeIds])).rows;
    const allDishIds = [...new Set([...dishIds, ...links.map((link) => link.dish_id)])];
    const allRecipeIds = [...new Set([...recipeIds, ...links.map((link) => link.recipe_id)])];
    const dishes = new Map((await query('select id, name, countries, country_codes, recipe_id, aliases, image_url, image_credit, meals, source from cuisine_dishes where id = any($1)', [allDishIds])).rows.map((row) => [row.id, row]));
    const recipes = new Map((await query("select id, doc from cuisine_recipes where id = any($1) and published and source <> 'historical'", [allRecipeIds])).rows.map((row) => [row.id, row.doc]));
    const recipesOf = new Map();
    const dishOf = new Map();
    for (const link of links) {
      if (!recipes.has(link.recipe_id) || !dishes.has(link.dish_id)) continue;
      recipesOf.set(link.dish_id, [...(recipesOf.get(link.dish_id) || []), link.recipe_id]);
      if (!dishOf.has(link.recipe_id)) dishOf.set(link.recipe_id, link.dish_id);
    }

    // 3. One entry per canonical dish. A recipe found by its own title joins its dish.
    const entries = new Map();
    for (const item of scored.values()) {
      const dishId = item.kind === 'dish' ? item.id : countryTotal === null ? dishOf.get(item.id) : null;
      if (dishId && dishes.has(dishId)) {
        const old = entries.get(`dish:${dishId}`);
        if (!old || item.score > old.score) entries.set(`dish:${dishId}`, { kind: 'dish', id: dishId, score: item.score, matched: item.matched });
      } else if (item.kind === 'recipe' && recipes.has(item.id)) {
        entries.set(`recipe:${item.id}`, { kind: 'recipe', id: item.id, score: item.score, matched: item.matched });
      }
    }
    // "Gambian Domoda with sweet potato" is a recipe for Domoda, not a second dish.
    for (const [key, entry] of [...entries]) {
      if (!key.startsWith('recipe:')) continue;
      const recipe = recipes.get(entry.id);
      if (!recipe || (dishOf.get(recipe.id) && dishes.has(dishOf.get(recipe.id)))) continue;
      const title = foldSearch(recipe.title);
      const matches = [...entries.values()].filter((item) => item.kind === 'dish').map((item) => dishes.get(item.id)).filter((dish) => {
        if (!dish || (dish.source && dish.source === 'wikidata')) return false;
        const name = foldSearch(dish.name);
        if (name.length < 4 || !` ${title} `.includes(` ${name} `)) return false;
        const names = (dish.country_codes || []).map((code) => foldSearch(countryByCode(code)?.name || ''));
        const labels = classifications(recipe);
        const recipeCountries = [...(labels.countries || []), ...(labels.cuisines || []), recipe.cuisine || ''].map((name) => foldSearch(name));
        return names.some((name) => name && recipeCountries.includes(name));
      });
      if (matches.length !== 1) continue;
      const dish = matches[0];
      recipesOf.set(dish.id, [...new Set([...(recipesOf.get(dish.id) || []), recipe.id])]);
      entries.delete(key);
    }
    // Place filter for "Nigerian soup": keep dishes cooked there and recipes labelled with it.
    let list = [...entries.values()].map((entry) => {
      const dish = entry.kind === 'dish' ? dishes.get(entry.id) : null;
      const bonus = (dish ? ((recipesOf.get(entry.id) || []).length ? 3 : 0) + (dish.image_url ? 1 : 0) + (dish.source && dish.source !== 'wikidata' ? 12 : 0) : 2);
      return { ...entry, score: entry.score + bonus };
    });
    const seenNames = new Set();
    const keptDishes = [];
    list = list.sort((a, b) => b.score - a.score).filter((entry) => {
      if (countryTotal !== null) return true;
      if (entry.kind !== 'dish') {
        const name = `recipe|${foldSearch(recipes.get(entry.id).title)}`;
        if (seenNames.has(name)) return false;
        seenNames.add(name);
        return true;
      }
      const dish = dishes.get(entry.id);
      const name = foldSearch(dish.name);
      const same = keptDishes.filter((item) => foldSearch(dishes.get(item.id).name) === name);
      const curated = (row) => Boolean(row?.source && row.source !== 'wikidata');
      if (same.length && curated(dish) && !same.some((item) => curated(dishes.get(item.id)))) {
        for (const item of same) item.drop = true;
        for (let index = keptDishes.length - 1; index >= 0; index -= 1) if (keptDishes[index].drop) keptDishes.splice(index, 1);
      } else if (same.length) {
        const priorCurated = same.some((item) => curated(dishes.get(item.id)));
        const overlap = same.some((item) => (dishes.get(item.id).country_codes || []).some((code) => (dish.country_codes || []).includes(code)));
        if (!curated(dish) || !priorCurated || overlap || !(dish.country_codes || []).length) return false;
      }
      keptDishes.push(entry);
      return true;
    }).filter((entry) => !entry.drop);
    if (place && text) list = list.filter((entry) => entry.kind === 'dish' ? (dishes.get(entry.id).country_codes || []).includes(place.code) : classifications(recipes.get(entry.id)).countries.some((name) => foldSearch(name) === foldSearch(place.name)) || foldSearch(countryOf(recipes.get(entry.id).cuisine)) === foldSearch(place.name));
    if (meal && place && text) list = list.filter((entry) => entry.kind === 'recipe' ? (recipes.get(entry.id).meals || []).includes(meal) : (dishes.get(entry.id).meals || []).includes(meal));

    const present = (entry) => {
      if (entry.kind === 'dish') {
        const dish = dishes.get(entry.id);
        const linked = (recipesOf.get(entry.id) || []).map((id) => recipes.get(id)).filter(Boolean).sort((a, b) => (SOURCE_ORDER[a.source] ?? 3) - (SOURCE_ORDER[b.source] ?? 3));
        const available = place ? linked.filter((recipe) => classifications(recipe).countries.some((name) => foldSearch(name) === foldSearch(place.name)) || foldSearch(countryOf(recipe.cuisine)) === foldSearch(place.name)) : linked;
        const best = available[0];
        const fallbackId = place ? '' : dish.recipe_id;
        return {
          kind: 'dish', id: `dish:${dish.id}`, dishId: dish.id, name: dish.name,
          countries: (dish.country_codes || []).map((code) => countryByCode(code)?.name || code),
          countryCodes: dish.country_codes || [], aliases: (dish.aliases || []).slice(0, 6),
          image: dish.image_url || best?.image || '', imageCredit: dish.image_url ? dish.image_credit : '',
          recipeId: best?.id || fallbackId || '', recipeCount: available.length || (fallbackId ? 1 : 0), minutes: Number(best?.minutes) || null,
          recipeSource: best ? sourceLabel(best.source) : '',
          ingredients: best ? (best.ingredients || []).map((item) => ({ name: item.name, amount: item.amount, unit: item.unit })) : [],
          servings: best?.servings || null, matched: entry.matched, score: Math.round(entry.score),
        };
      }
      const recipe = recipes.get(entry.id);
      const labels = classifications(recipe);
      return {
        kind: 'recipe', id: `recipe:${recipe.id}`, dishId: '', name: recipe.title,
        countries: labels.countries.length ? labels.countries : labels.cuisines, countryCodes: [], aliases: [],
        image: recipe.image || '', imageCredit: '', recipeId: recipe.id, recipeCount: 1, minutes: Number(recipe.minutes) || null,
        recipeSource: sourceLabel(recipe.source), ingredients: (recipe.ingredients || []).map((item) => ({ name: item.name, amount: item.amount, unit: item.unit })),
        servings: recipe.servings || null, matched: entry.matched, score: Math.round(entry.score),
      };
    };

    if (countryTotal !== null) {
      const presented = [...entries.values()].map(present);
      const knownNames = new Map(dishRecords().map((dish) => [foldSearch(dish.name), dish]));
      const recorded = presented.map((hit) => {
        const dish = knownNames.get(foldSearch(hit.name));
        return dish ? { ...hit, kinds: dish.kinds || [], summary: hit.summary || dish.summary || '' } : hit;
      });
      const seen = new Set(recorded.map((hit) => foldSearch(hit.name)));
      const browsed = browseCountry([...recorded, ...recordedCountryDishes(place.code, seen)], { kind });
      const shown = browsed.results.slice(offset, offset + limit);
      return {
        query: asked, corrected: '', didYouMean: '', place: { code: place.code, name: place.name },
        meal, mealUnrecorded, results: shown, regional: [], related: [], categories: browsed.categories,
        total: browsed.total,
        nextCursor: offset + limit < browsed.total ? Buffer.from(String(offset + limit)).toString('base64url') : null,
      };
    }

    // 4. Order: exact and alias matches, their regional variations, then everything else, mixing countries
    // within each band so one country's many dishes never bury another cuisine.
    list.sort((a, b) => b.score - a.score || String(a.matched).localeCompare(String(b.matched)));
    // A word shared by many dishes ("chicken", "rice") is browsing: only a dish named exactly that leads.
    const { uses } = await loadWords();
    const generic = Boolean(text) && text.split(' ').every((word) => (uses.get(word) || 0) >= 8);
    const lead = list[0] && list[0].kind === 'dish' ? list[0] : null;
    const exactName = lead && foldSearch(dishes.get(lead.id).name) === text;
    // Otherwise it leads only when it is the one dish that starts with or is named by what was typed ("egusi").
    const strong = list.filter((entry) => entry.kind === 'dish' && entry.score >= 86);
    const top = lead && (exactName || (!generic && lead.score >= 96) || (!generic && strong.length === 1 && lead.score >= 86)) ? lead : null;
    const topName = top ? foldSearch(dishes.get(top.id).name) : '';
    const isVariation = (entry) => top && entry !== top && entry.kind === 'dish' && topName.length >= 3 && foldSearch(dishes.get(entry.id).name).split(' ').includes(topName.split(' ')[0]);
    const bands = new Map();
    for (const entry of list) {
      if (entry === top || isVariation(entry)) continue;
      const band = Math.floor(entry.score / 12);
      if (!bands.has(band)) bands.set(band, []);
      bands.get(band).push(entry);
    }
    const mixed = [];
    for (const band of [...bands.keys()].sort((a, b) => b - a)) {
      const groups = new Map();
      for (const entry of bands.get(band)) {
        const country = entry.kind === 'dish' ? (dishes.get(entry.id).country_codes || [])[0] || '' : recipes.get(entry.id).cuisine || '';
        if (!groups.has(country)) groups.set(country, []);
        groups.get(country).push(entry);
      }
      const curatedFirst = (entry) => entry.kind === 'dish' && dishes.get(entry.id)?.source && dishes.get(entry.id).source !== 'wikidata';
      const queues = [...groups.values()];
      for (const queue of queues) queue.sort((a, b) => Number(curatedFirst(b)) - Number(curatedFirst(a)) || b.score - a.score);
      queues.sort((a, b) => Number(curatedFirst(b[0])) - Number(curatedFirst(a[0])) || b[0].score - a[0].score);
      while (queues.some((queue) => queue.length)) for (const queue of queues) if (queue.length) mixed.push(queue.shift());
    }
    const variations = top ? list.filter(isVariation) : [];
    const ordered = [...(top ? [top] : []), ...variations, ...mixed].map(present);

    // Regional versions of the top dish: each country that cooks it, with that country's recipe when one exists.
    let regional = [];
    if (top) {
      const dish = dishes.get(top.id);
      const linked = (recipesOf.get(top.id) || []).map((id) => recipes.get(id)).filter(Boolean);
      if ((dish.country_codes || []).length > 1) regional = dish.country_codes.map((code) => {
        const country = countryByCode(code)?.name || code;
        const recipe = linked.find((item) => classifications(item).countries.some((name) => foldSearch(name) === foldSearch(country)) || (foldSearch(countryOf(item.cuisine)) === foldSearch(country) || foldSearch(countryOf(item.title)) === foldSearch(country)));
        return { kind: 'variation', id: `variation:${dish.id}:${code}`, dishId: dish.id, name: dish.name, countries: [country], countryCodes: [code], aliases: [], image: recipe?.image || dish.image_url || '', imageCredit: '', recipeId: recipe?.id || '', recipeCount: recipe ? 1 : 0, minutes: Number(recipe?.minutes) || null, recipeSource: recipe ? sourceLabel(recipe.source) : '', ingredients: recipe ? (recipe.ingredients || []).map((item) => ({ name: item.name, amount: item.amount, unit: item.unit })) : [], servings: recipe?.servings || null, matched: '', score: 0 };
      }).sort((a, b) => Number(Boolean(b.recipeId)) - Number(Boolean(a.recipeId)));
    }

    // A country-qualified query must not advertise another country's recipe as its lead result.
    if (place && top) {
      const selected = regional.find(item => item.countryCodes.includes(place.code));
      if (selected) {
        const index = ordered.findIndex(item => item.dishId === selected.dishId && item.kind === 'dish');
        if (index >= 0) ordered[index] = { ...selected, score: ordered[index].score, matched: ordered[index].matched };
        regional = regional.filter(item => item.id !== selected.id);
      }
    }

    // Related dishes stay in their own section. A recorded link, such as Jollof to Thieboudienne, is a different dish.
    const presentRelated = (row) => ({ kind: 'dish', id: `dish:${row.id}`, dishId: row.id, name: row.name, countries: (row.country_codes || []).map((code) => countryByCode(code)?.name || code), countryCodes: row.country_codes || [], aliases: (row.aliases || []).slice(0, 4), image: row.image_url || '', imageCredit: row.image_credit || '', recipeId: row.recipe_id || '', recipeCount: row.recipe_id ? 1 : 0, minutes: null, recipeSource: '', ingredients: [], servings: null, matched: '', score: 0 });
    let related = [];
    if (top && offset === 0) {
      const dish = dishes.get(top.id);
      const named = (await query('select doc from cuisine_dishes where id = $1', [dish.id])).rows[0]?.doc?.related || [];
      const keys = named.length ? [] : [...new Set([dish.name, ...(dish.aliases || [])].flatMap((name) => foldSearch(name).split(' ')).filter((word) => word.length >= 4 && !STOP.has(word) && !topName.split(' ').includes(word)))];
      if (keys.length && (dish.country_codes || []).length) {
        const rows = (await query(`select id, name, countries, country_codes, recipe_id, aliases, image_url, image_credit, meals from cuisine_dishes
          where id <> $1 and country_codes && $2::text[] and exists(select 1 from cuisine_search_terms t where t.entity_kind='dish' and t.entity_id = cuisine_dishes.id and t.normalized ~ $3)
          order by (recipe_id <> '') desc, (image_url <> '') desc, name limit 6`, [dish.id, dish.country_codes, `\\m(${keys.map((word) => word.replace(/[^a-z0-9]/g, '')).filter(Boolean).join('|')})\\M`])).rows;
        const relatedSeen = new Set();
        related = rows.filter((row) => { const key = foldSearch(row.name); if (relatedSeen.has(key)) return false; relatedSeen.add(key); return true; }).map(presentRelated);
      }
      if (named.length) {
        const extra = (await query(`select id, name, country_codes, recipe_id, aliases, image_url, image_credit from cuisine_dishes where name = any($1::text[])`, [named])).rows;
        for (const row of extra) {
          if (related.some((item) => item.dishId === row.id)) continue;
          related.push(presentRelated(row));
        }
      }
    }

    const page = ordered.slice(offset, offset + limit);
    const total = ordered.length;
    return {
      query: asked, corrected: corrected && corrected !== foldSearch(intent.q) ? corrected : '',
      didYouMean: corrected && top ? (top.matched || dishes.get(top.id).name) : '',
      place: place ? { code: place.code, name: place.name } : null, meal, mealUnrecorded,
      results: page, regional: offset === 0 ? regional : [], related,
      total, nextCursor: offset + limit < total ? Buffer.from(String(offset + limit)).toString('base64url') : null,
    };
  }
}

export const decodeCursor = (cursor) => { const value = Number(Buffer.from(String(cursor || ''), 'base64url').toString()); return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0; };
