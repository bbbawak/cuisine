import { openAssistant } from '@/features/assistant/openAssistant';
import { submittedDishHit } from '../../../shared/dish-suggestions';
import { groupByTier } from '../../../shared/match-tier';
import { Photo } from '@/kit/Photo';
import {useAutocomplete} from './Autocomplete';
import { DishDropdown, suggestKeys, useDishSuggest } from './DishSuggest';
import { hitHref } from '@/lib/dishSearch';
import {GeneratedDish} from './GeneratedDish';
import {DishFamily, type DishFamilyView} from './DishFamily';
import {RegionalVersions} from './RegionalVersions';
import {searchSuggestions} from '../../../shared/search-suggestions';
import { type Recipe } from '@/lib/chefApi';
import { usePantryInventory } from './usePantryInventory';
import { ExploreKitchen } from './ExploreKitchen';
import { pantryReadiness } from '../../../shared/pantry-match';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, Pressable, Text, TextInput, View, Image, useWindowDimensions } from 'react-native';
import { Icon, IconName } from '@/kit/Icon';
import { kitchen } from '@/lib/kitchen';
import { blockedReason, type Life } from '@/lib/safety';
import { archiveDishName, Page, RecipeGrid, Status, Choice, useLoad } from '@/features/menu/ui';
import { matchCountry, countryByCode, cuisinePlace } from '../../../shared/world';
import { countryOf } from '../../../shared/cuisine';
import { foldSearch, parseSearchIntent, replaceInferredFilters, searchResultLine } from '../../../shared/catalog-search';
import { exactDishes } from '../../../shared/dish-identity';
import { interpretPlaceQuery } from '../../../shared/food-discovery';
import { mealPairing } from '../../../shared/meal-pairing';
import { writtenRecipeFor } from '@/lib/catalog';
import { shouldWriteGeneratedDish } from '../../../shared/generate-dish';
import { withCuisineVersions } from '../../../shared/cuisine-versions';
import { presentFamily, withProposedStyles } from '../../../shared/dish-families';
import { sameDish } from '../../../shared/recipe-pipeline';
import { nearSpelling } from '../../../shared/catalog-search';
import { writePublicRecipe } from '@/lib/writeRecipe';
import { cookingQuery } from '@/lib/cookingSession';
import { interpretCookingRequest } from '../../../shared/cooking-intent';
import { mealExperience } from '../../../shared/recipe-quality';
import { recipeSourceLine } from '../../../shared/recipe-provenance';
import { ResultPager } from '@/kit/ResultPager';
import { loadCuisinePage, searchPublishedCatalog } from '@/lib/catalog';
import { cookHref } from '../../../shared/cook-flow';
import { cardTime } from '@/lib/time';
import { AVOID_CHOICES, AVOID_NOTICE, DIET_CHOICES, NUTRITION_NOTICE, canonicalAvoid, canonicalDiet, dietTitle, filtersActive, fitsFilters, fitsTime, listOf, prepFact, recipeFilters } from '../../../shared/recipe-filters';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { useTheme } from '@/theme/ThemeProvider';
import { PeopleFinder } from '@/features/community/GroupsBoard';

export function SearchScreen({ initialFilters = false }: { initialFilters?: boolean } = {}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const split = width >= 1024;
  const router = useRouter();
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [saveError, setSaveError] = useState('');
  const [searchOn, setSearchOn] = useState(false);
  const inventory = usePantryInventory();
  const params = useLocalSearchParams<{ q?: string; country?: string; sort?: string; cuisine?: string; time?: string; mode?: string; meal?: string; diet?: string; avoid?: string; creator?: string; ai?: string; tested?: string; difficulty?: string; source?: string; ingredients?: string }>();
  const [query, setQuery] = useState(params.q || '');
  const [sort, setSort] = useState(params.sort || 'relevance');
  const [country, setCountry] = useState(params.country || '');
  const [cuisine, setCuisine] = useState(params.cuisine || '');
  const [time, setTime] = useState(Number(params.time) || 0);
  // Dietary preferences combine ("vegetarian,gluten-free"). So do ingredients to avoid.
  const [diet, setDiet] = useState(listOf(params.diet, canonicalDiet).join(','));
  const [avoid, setAvoid] = useState(listOf(params.avoid, canonicalAvoid).join(','));
  const [creator, setCreator] = useState(params.creator || '');
  const [ai, setAi] = useState(params.ai || '');
  const [tested, setTested] = useState(params.tested || '');
  const [difficulty, setDifficulty] = useState(params.difficulty || '');
  const [meal, setMeal] = useState(params.meal || '');
  const [source, setSource] = useState(params.source || '');
  const [ingredients, setIngredients] = useState(params.ingredients || '');
  const [browse, setBrowse] = useState(initialFilters || params.mode === 'all');
  const [filters, setFilters] = useState(initialFilters);
  const [cuisineQuery, setCuisineQuery] = useState('');
  const [ingredientFind, setIngredientFind] = useState('');
  useEffect(() => { setQuery(params.q || ''); setCuisine(params.cuisine || ''); setCountry(params.country || ''); setSort(params.sort || 'relevance'); setTime(Number(params.time) || 0); setBrowse(initialFilters || params.mode === 'all'); setMeal(params.meal || ''); setDiet(listOf(params.diet, canonicalDiet).join(',')); setAvoid(listOf(params.avoid, canonicalAvoid).join(',')); setCreator(params.creator || ''); setAi(params.ai || ''); setTested(params.tested || ''); setDifficulty(params.difficulty || ''); setSource(params.source || ''); setIngredients(params.ingredients || ''); }, [params.q, params.sort, params.country, params.cuisine, params.time, params.mode, params.meal, params.diet, params.avoid, params.creator, params.ai, params.tested, params.difficulty, params.source, params.ingredients, initialFilters]);
  const picked = recipeFilters({ diet, avoid, creator, ai, tested });
  const active = Boolean(query.trim() || country || cuisine || time || diet || filtersActive(picked) || difficulty || meal || source || ingredients.trim());
  const pageKey = JSON.stringify({ query, sort, country, cuisine, diet, avoid, creator, ai, tested, time, difficulty, meal, source, ingredients, browse, filters });
  const [position, setPosition] = useState({ key: '', index: 0 });
  const index = position.key === pageKey ? position.index : 0;
  const [settled, setSettled] = useState(pageKey);
  const cursors = useRef(new Map<string, string>());
  useEffect(() => { const timer = setTimeout(() => setSettled(pageKey), 200); return () => clearTimeout(timer); }, [pageKey]);
  const load = useCallback(async () => {
    const state = JSON.parse(settled) as { query: string; sort: string; country: string; cuisine: string; diet: string; avoid: string; creator: string; ai: string; tested: string; time: number; difficulty: string; meal: string; source: string; ingredients: string; browse: boolean; filters: boolean };
    const result = await searchPublishedCatalog({ q: state.query, sort: state.sort, country: state.country, cuisine: state.cuisine, diet: state.diet, avoid: state.avoid, creator: state.creator, ai: state.ai, tested: state.tested, time: state.time, difficulty: state.difficulty, meal: state.meal, source: state.source, ingredients: state.ingredients }, index, '', 12, cursors.current.get(`${settled}:${index}`) || '');
    return { ...result, requestKey: `${settled}:${index}` };
  }, [settled, index]);
  const { data, loading, error, reload } = useLoad(load);
  // Styles for a new food are written in the background. The first answer says so, and the page asks once more.
  const askedAgain = React.useRef('');
  useEffect(() => {
    if (!data?.proposedPending || askedAgain.current === pageKey) return undefined;
    askedAgain.current = pageKey;
    const timer = setTimeout(reload, 3500);
    return () => clearTimeout(timer);
  }, [data, pageKey, reload]);
  // Allergies, intolerances, diets and dislikes saved in Food and lifestyle are hard filters on results.
  const [life, setLife] = useState<Life | null>(null);
  useFocusEffect(useCallback(() => { reload(); let live = true; kitchen.saved().then((ids) => { if (live) setSavedIds(ids); }).catch(() => undefined); kitchen.life().then((value) => { if (live) setLife(value); }).catch(() => undefined); return () => { live = false; }; }, [reload]));
  const toggleSave = async (recipe: Recipe) => { const previous = savedIds; const next = previous.includes(recipe.id) ? previous.filter((id) => id !== recipe.id) : [...previous, recipe.id]; setSavedIds(next); setSaveError(''); try { await kitchen.saveSaved(next); } catch { setSavedIds(previous); setSaveError('Could not save that recipe. Please try again.'); } };
  const pending = loading || settled !== pageKey || (!error && data?.requestKey !== `${pageKey}:${index}`);
  const [suggestionFocus,setSuggestionFocus]=useState(!params.q);
  const [activeSuggestion,setActiveSuggestion]=useState(-1);
  const suggestions=useAutocomplete(query,data?.recipes||[]);
  const ingredientSuggestions=suggestions.filter((item)=>item.kind==='ingredient');
  const pickedIngredients=ingredients.split(',').map((item)=>item.trim()).filter(Boolean);
  const ingredientOn=(label:string)=>pickedIngredients.some((item)=>item.toLowerCase()===label.toLowerCase());
  const toggleIngredient=(label:string)=>{const next=ingredientOn(label)?pickedIngredients.filter((item)=>item.toLowerCase()!==label.toLowerCase()):[...pickedIngredients,label];write({ingredients:next.join(', ')});};
  // Worldwide dish predictions from the shared search engine, the same list Home shows.
  const dishSuggest=useDishSuggest(suggestionFocus?query:'');
  const showSuggestions=suggestionFocus&&Boolean(query.trim());
  const leftOut = (data?.recipes || []).flatMap((recipe) => { const reason = blockedReason(recipe, life); return reason ? [{ id: recipe.id, title: recipe.title, reason }] : []; });
  const askedSearch = Boolean(query.trim());
  const results = {...data, recipes:(data?.recipes||[]).filter((recipe) => !leftOut.some((item) => item.id === recipe.id) && fitsFilters(recipe, picked) && fitsTime(recipe, time)),suggestions:data?.suggestions||[],completions:data?.completions||[],related:(data?.related||[]).filter((recipe: Recipe) => !blockedReason(recipe, life) && fitsFilters(recipe, picked) && fitsTime(recipe, time)),excluded:data?.excluded||[],dishes:data?.dishes||[],relatedDishes:filtersActive(picked)?[]:data?.relatedDishes||[],clarifications:data?.clarifications||[],geographic:data?.geographic||null,hasMore:data?.hasMore||false,country:data?.country||null,notice:data?.notice||'',alternatives:data?.alternatives||[]};
  const loadCuisines = useCallback(() => cuisineQuery.trim() && filters ? loadCuisinePage(cuisineQuery, '', 0, 8) : Promise.resolve({ entries: [], hasMore: false, communityUnavailable: false }), [cuisineQuery, filters]);
  const { data: directory } = useLoad(loadCuisines);
  const matchedEntries = (directory?.entries || []).filter((entry) => cuisineQuery.trim() && entry.name.toLocaleLowerCase().includes(cuisineQuery.trim().toLocaleLowerCase()));
  const matches = [...new Set(matchedEntries.map((entry) => entry.name))];
  // A country with named dishes but no written recipe opens its dish page instead of an empty filter.
  const dishOnly = new Set(matchedEntries.filter((entry) => (entry as { recipes?: number }).recipes === 0 && !(entry.recipeIds || []).length).map((entry) => entry.name));
  const previewing = Boolean(query.trim() && !browse && !filters && !country && !cuisine && !time && !diet && !filtersActive(picked) && !difficulty && !meal && !source && !ingredients.trim());
  const resetFilters = () => { setCountry(''); setSource(''); setIngredients(''); setCuisine(''); setTime(0); setDiet(''); setAvoid(''); setCreator(''); setAi(''); setTested(''); setDifficulty(''); setMeal(''); setCuisineQuery(''); };
  const held = useRef({ q: query, country, cuisine, sort, time: String(time || ''), meal, diet, avoid, creator, ai, tested, difficulty, source, ingredients });
  held.current = { q: query, country, cuisine, sort, time: String(time || ''), meal, diet, avoid, creator, ai, tested, difficulty, source, ingredients };
  const pinned = useRef({ meal: false, time: false });
  const write = (patch: { q?: string; country?: string; cuisine?: string; sort?: string; time?: string; meal?: string; diet?: string; avoid?: string; creator?: string; ai?: string; tested?: string; difficulty?: string; source?: string; ingredients?: string; mode?: string }) => {
    const next = { ...held.current, mode: 'all', ...patch };
    if (patch.q && patch.q.trim()) {
      const request = cookingQuery(patch.q);
      if (request.intent === 'pantry') { router.push('/home/ingredients-discovery?pantry=1' as never); return; }
      if (request.intent === 'undecided') { setSaveError(request.reason); return; }
      if (request.intent === 'refuse' || request.intent === 'contradiction' || request.intent === 'clarify') { setSaveError(request.reason); return; }
      if (request.required.length && !request.dish && !request.excluded.length && !request.diet && !request.minutes && !request.technique && !request.price && !request.occasion) { router.push(`/home/ingredients-discovery?ingredients=${encodeURIComponent(request.required.join(','))}` as never); return; }
      if (request.sentence) patch = { ...patch, q: request.sentence };
      const place = interpretPlaceQuery(patch.q);
      if (place && 'code' in place && place.code && !place.clarify && place.kind !== 'city') { next.q = ''; next.country = place.code; }
      const replaced = replaceInferredFilters(next, patch.q, pinned.current);
      next.meal = replaced.meal;
      next.time = replaced.time;
      if (replaced.meal) pinned.current.meal = false;
      if (replaced.time) pinned.current.time = false;
    } else {
      if (patch.meal !== undefined) pinned.current.meal = true;
      if (patch.time !== undefined) pinned.current.time = true;
    }
    if (patch.q && !next.country && !next.cuisine && !next.diet && !next.avoid && !next.creator && !next.ai && !next.tested && !next.time && !next.meal && !next.difficulty && !next.source && !next.ingredients) {
      if (mealPairing(patch.q)) {
        router.push({ pathname: '/home/meal', params: { q: patch.q } });
        return;
      }
      const heard = parseSearchIntent({ q: patch.q }) as { time?: number | string; meal?: string };
      if (Number(heard.time) > 0) next.time = String(heard.time);
      if (heard.meal) next.meal = heard.meal;
      if (!Number(heard.time) && !heard.meal) {
        const exact = exactDishes(patch.q);
        if (exact.length === 1 && exact[0].recipeId && !next.country && !next.cuisine && !next.diet && !next.avoid && !next.creator && !next.ai && !next.tested && !next.difficulty && !next.ingredients) { router.push(`/home/recipe/${exact[0].recipeId}` as never); return; }
        const written = writtenRecipeFor(patch.q);
        if (written?.id) { router.push(`/home/recipe/${written.id}`); return; }
      }
    }
    held.current = { q: next.q, country: next.country, cuisine: next.cuisine, sort: next.sort || 'relevance', time: String(next.time || ''), meal: next.meal, diet: listOf(next.diet, canonicalDiet).join(','), avoid: listOf(next.avoid, canonicalAvoid).join(','), creator: next.creator, ai: next.ai, tested: next.tested, difficulty: next.difficulty, source: next.source, ingredients: next.ingredients };
    setQuery(next.q); setCountry(next.country); setCuisine(next.cuisine); setSort(next.sort || 'relevance'); setTime(Number(next.time) || 0); setMeal(next.meal); setDiet(held.current.diet); setAvoid(held.current.avoid); setCreator(next.creator); setAi(next.ai); setTested(next.tested); setDifficulty(next.difficulty); setSource(next.source); setIngredients(next.ingredients); setBrowse(next.mode === 'all'); setSuggestionFocus(false);
    router.setParams({ ...next, diet: held.current.diet, avoid: held.current.avoid });
  };
  const openedMeal = useRef(false);
  useEffect(() => {
    const asked = String(params.q || '');
    if (openedMeal.current || !mealPairing(asked)) return;
    if (params.country || params.cuisine || params.diet || params.avoid || params.creator || params.ai || params.tested || params.time || params.meal || params.difficulty || params.source || params.ingredients) return;
    openedMeal.current = true;
    router.replace({ pathname: '/home/meal', params: { q: asked } });
  }, [params.q]);
  const spokenKey = useRef('');
  useEffect(() => {
    const spoken = parseSearchIntent({ q: query }) as { time?: number | string; meal?: string };
    const nextTime = Number(spoken.time) || 0;
    const nextMeal = spoken.meal || '';
    const needTime = nextTime > 0 && !(time > 0);
    const needMeal = Boolean(nextMeal) && !meal;
    if (!needTime && !needMeal) return;
    const key = `${query}:${nextTime}:${nextMeal}`;
    if (spokenKey.current === key) return;
    spokenKey.current = key;
    // setParams during the first effect runs before the root layout is mounted and blanks the page.
    const timer = setTimeout(() => {
      try { write({ ...(nextTime > 0 && !(time > 0) ? { time: String(nextTime) } : {}), ...(nextMeal && !meal ? { meal: nextMeal } : {}) }); } catch { if (nextTime > 0) setTime(nextTime); if (nextMeal) setMeal(nextMeal); }
    }, 0);
    return () => clearTimeout(timer);
  }, [query, time]);
  const ink = { color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 };
  const muted = { color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 23 };
  const heading = { color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 24 };
  const pill = { minHeight: 44, justifyContent: 'center' as const, borderRadius: 999, borderWidth: 0, backgroundColor: colors.accentSoft, paddingHorizontal: 16 };
  const selectedCountry = countryByCode(country) || matchCountry(country);
  const understood = parseSearchIntent({ q: query, time });
  const countryLabel = selectedCountry?.code === 'CG' ? 'Republic of the Congo' : selectedCountry?.name || country;
  const ambiguousCongo = cuisineQuery.trim().toLowerCase() === 'congo';
  const applyClassification = (value: string) => { if (value.trim().toLowerCase() === 'congo') return; const place = matchCountry(value); if (place) { setCountry(place.code); setCuisine(''); } else { setCuisine(value.trim()); setCountry(''); } router.setParams({ sort, country: place?.code || '', cuisine: place ? '' : value.trim(), q: query, time: String(time || ''), diet, avoid, creator, ai, tested, difficulty, meal, source, ingredients, mode: 'all' }); setCuisineQuery(''); setBrowse(true); };
  const openDirectory = () => { setFilters(false); router.push({ pathname: '/home/cuisines', params: { country, returnQ: query, time: String(time || ''), diet, avoid, creator, ai, tested, difficulty, meal, source, ingredients, sort, mode: 'all' } }); };
  // Each result compares the recipe with the saved pantry: what is missing by name, and how much is covered.
  const pantryNote=(recipe:Recipe)=>{if(inventory.loading)return 'Checking pantry…';if(inventory.error)return 'Pantry unavailable';if(!inventory.data?.stock.length)return 'Pantry not set up · recipe still shown';const review=pantryReadiness(recipe,inventory.data.stock,{assumeStaples:inventory.data.preferences.assumeStaples});const names=review.missing.map((line)=>line.name);const need=names.length?` · need ${names.slice(0,4).join(', ')}${names.length>4?` +${names.length-4} more`:''}`:'';const have=review.lines.filter((line)=>line.state==='available').length;return `${review.label}${need} · you have ${have} of ${review.lines.length}`;};
  const rowNote = (recipe: Recipe) => [prepFact(recipe), leftOut.find((item) => item.id === recipe.id)?.reason, inventory.data?.stock.length ? pantryNote(recipe) : ''].filter(Boolean).join(' · ');
  const droppedByFilter = (data?.recipes || []).filter((recipe) => !fitsFilters(recipe, picked) || !fitsTime(recipe, time)).length;
  const publishedCount = typeof data?.total === 'number' ? Math.max(0, data.total - droppedByFilter) : results.recipes.length;
  const resultLine = searchResultLine(query.trim(), results.recipes, publishedCount);
  const longer = ((data?.longer || []) as Recipe[]).filter((recipe) => !blockedReason(recipe, life) && fitsFilters(recipe, picked) && !fitsTime(recipe, time));
  const catalogDishes = (results.dishes || []).filter((dish) => dish.name);
  const shownRecipeIds = new Set(results.recipes.map((recipe) => recipe.id));
  // A dish that links to a recipe not loaded here cannot be checked against the chosen filters, so it is not offered while any are on.
  const linked = filtersActive(picked) ? [] : catalogDishes.filter((dish) => dish.recipeId && !shownRecipeIds.has(dish.recipeId));
  const unwritten = catalogDishes.filter((dish) => !dish.recipeId);
  const bookNames = unwritten.filter((dish) => dish.source === 'historical').length;
  const unrecorded = ((data?.unrecorded || []) as { name: string; recipeId?: string; image?: string; imageCredit?: string; source?: string; countries?: string[]; aliases?: string[] }[]).filter((dish) => dish.name && !(dish.recipeId && shownRecipeIds.has(dish.recipeId)));
  const [dishLimit, setDishLimit] = useState(48);
  const [pickedDish, setPickedDish] = useState<{ name: string; countries?: string[]; aliases?: string[]; source?: string; sourceUrl?: string } | null>(null);
  const [showLonger, setShowLonger] = useState(false);
  useEffect(() => { setDishLimit(48); setShowLonger(false); setPickedDish(null); }, [pageKey]);
  const [generated, setGenerated] = useState({ writing: false, ready: false, failed: false });
  const onGenerated = useCallback((state: { writing: boolean; ready: boolean; failed: boolean }) => { setGenerated((old) => old.writing === state.writing && old.ready === state.ready && old.failed === state.failed ? old : state); }, []);
  const askedDish = (understood.q || query).trim();
  const dishQuery = String(data?.corrected || askedDish).trim();
  const placeOnly = Boolean(matchCountry(askedDish) || (!/\s/.test(askedDish) && cuisinePlace(askedDish)));
  const dishListed = !pending && results.recipes.some((recipe) => recipe.source !== 'historical' && sameDish(askedDish, recipe.title));
  const spelledDish = (results.suggestions || []).some((name) => nearSpelling(askedDish, name));
  // A broad search (a region like "African food", or one with several recipes) is browsing, not a request for one dish.
  const broadSearch = results.recipes.length >= 2 || /^(africa|europe|asia|caribbean|mediterranean|middle east(ern)?|north america|south america|latin america|oceania)$/i.test(askedDish);
  const exactStoredDish = catalogDishes.some((dish) => foldSearch(dish.name) === foldSearch(dishQuery) || (dish.aliases || []).some((alias) => foldSearch(alias) === foldSearch(dishQuery)));
  const catalogMiss = !pending && !results.recipes.length && !exactStoredDish && !(results.excluded || []).length && !longer.length;
  const storedFamily = !pending && !placeOnly ? presentFamily(askedDish, results.recipes, results.dishes) : null;
  const styledFamily = !pending && !placeOnly ? withProposedStyles(storedFamily, askedDish, data?.proposed || [], results.recipes) : null;
  const family: DishFamilyView | null = !pending && !placeOnly && !leftOut.length && !time && !meal && !diet && !filtersActive(picked) && !country && !cuisine && !difficulty && !source && !ingredients.trim() ? withCuisineVersions(styledFamily, askedDish, data?.versions || [], results.recipes) : null;
  const exactDish = (results.dishes || []).find((dish: { name?: string; aliases?: string[]; recipeId?: string; summary?: string; countries?: string[] }) => foldSearch(dish.name) === foldSearch(dishQuery) || (dish.aliases || []).some((alias) => foldSearch(alias) === foldSearch(dishQuery)));
  const missingPublished = Boolean(exactDish && !exactDish.recipeId && !results.recipes.length);
  const askedDishWrite = missingPublished || catalogMiss;
  const dishChoice = (results.clarifications || []).some((choice: { kind?: string }) => choice.kind === 'dish');
  // Regional versions come from the server, which has already applied every filter. A dish with versions is never
  // answered by writing one more generic recipe.
  const regional = !pending && data?.regional?.versions && (data.regional.versions.length || data.regional.discovery.state === 'running' || data.regional.discovery.checked) ? data.regional : null;
  const regionalIds = new Set((regional?.versions || []).map((version) => version.recipeId).filter(Boolean));
  const listedRecipes = results.recipes.filter((recipe) => !regionalIds.has(recipe.id));
  // Closest matches first, then related dishes, then the rest. A single tier shows no headings.
  const tiers = !family && query.trim() ? groupByTier(listedRecipes, query.trim()) : [{ tier: '', recipes: listedRecipes, title: '', note: '' }];
  const familyHasRecipe = Boolean(family?.members?.some((member) => member.recipeId));
  const plan = data?.plan;
  const planBlocksWrite = plan?.fallback?.kind === 'choose' || plan?.fallback?.kind === 'refuse' || plan?.fallback?.kind === 'clarify' || plan?.fallback?.kind === 'explain';
  const askedIntent = interpretCookingRequest(query.trim());
  const constraintMiss = !results.recipes.length && Boolean(askedIntent.diet || askedIntent.excluded.length || askedIntent.minutes || askedIntent.required.length || askedIntent.price || (askedIntent.occasion && !askedIntent.dish) || askedIntent.technique);
  const intentBlocksWrite = askedIntent.intent === 'refuse' || askedIntent.intent === 'contradiction' || askedIntent.intent === 'clarify' || askedIntent.intent === 'undecided' || askedIntent.intent === 'pantry' || constraintMiss;
  const willWrite = !regional && !intentBlocksWrite && !planBlocksWrite && !understood.unsupportedConstraints.length && !dishChoice && !(family && familyHasRecipe) && !pending && !dishListed && !broadSearch && !spelledDish && browse && askedDishWrite && Boolean(dishQuery) && (!source || source === 'generated') && !placeOnly && shouldWriteGeneratedDish(dishQuery, { place: placeOnly, excluded: leftOut.length > 0 || results.excluded.length > 0 || longer.length > 0, filtered: Boolean(time || diet || filtersActive(picked) || difficulty || meal || country || cuisine || ingredients.trim()), dish: askedDishWrite });
  const otherUnwritten = unwritten.filter((dish) => !results.recipes.some((recipe) => sameDish(dish.name, recipe.title) || (dish.aliases || []).some((alias) => sameDish(alias, recipe.title))) && !(willWrite && foldSearch(dish.name) === foldSearch(dishQuery)));
  const generatedShown = willWrite && (generated.ready || ((generated.writing || willWrite) && !generated.failed));
  const dietList = picked.diets;
  const toggleIn = (list: string[], key: string) => (list.includes(key) ? list.filter((item) => item !== key) : [...list, key]);
  const creatorName = creator === 'community' ? 'Community cooks' : creator === 'chef' ? 'Verified chefs' : '';
  const avoidTitle = (key: string) => AVOID_CHOICES.find((choice) => choice.key === key)?.label || key;
  const filterLabel = [...dietList.map(dietTitle), ...picked.avoid.map((key) => `No ${avoidTitle(key).toLowerCase()}`), creatorName, ai ? 'No AI recipes' : '', tested ? 'Kitchen-tested' : '', meal, time ? `${time} min or less` : '', country ? countryLabel : '', cuisine].filter(Boolean).join(' · ');
  const field = { minHeight: 46, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, justifyContent: 'center' as const, backgroundColor: colors.surface };
  const quoted = query.trim() ? `“${query.trim()}”` : '';
  const sourceName = source === 'community' ? 'Community' : source === 'generated' ? 'AI-generated' : source === 'chef' ? 'Chefs' : source === 'catalog' ? 'Cuisine' : '';
  const resultTitle = family ? `Explore ${family.name}` : previewing ? (results.recipes.length ? 'Matching recipes' : 'Suggestions') : quoted && meal ? `${meal[0].toUpperCase() + meal.slice(1)} recipes for ${quoted}` : quoted ? `Recipes for ${quoted}` : filterLabel ? `Recipes · ${filterLabel}` : country ? `${countryLabel} recipes` : sourceName ? `${sourceName} recipes` : 'Discover something delicious';
  const chips = [
    country ? { label: countryLabel, clear: () => write({ country: '' }) } : null,
    meal ? { label: meal[0].toUpperCase() + meal.slice(1), clear: () => write({ meal: '' }) } : null,
    time ? { label: `${time} min or less`, clear: () => write({ time: '' }) } : null,
    sourceName ? { label: sourceName, clear: () => write({ source: '' }) } : null,
    difficulty ? { label: difficulty, clear: () => write({ difficulty: '' }) } : null,
    ...dietList.map((key) => ({ label: dietTitle(key), clear: () => write({ diet: dietList.filter((item) => item !== key).join(',') }) })),
    ...picked.avoid.map((key) => ({ label: `No ${avoidTitle(key).toLowerCase()}`, clear: () => write({ avoid: picked.avoid.filter((item) => item !== key).join(',') }) })),
    creatorName ? { label: creatorName, clear: () => write({ creator: '' }) } : null,
    ai ? { label: 'No AI recipes', clear: () => write({ ai: '' }) } : null,
    tested ? { label: 'Kitchen-tested', clear: () => write({ tested: '' }) } : null,
    cuisine ? { label: cuisine, clear: () => write({ cuisine: '' }) } : null,
    ingredients.trim() ? { label: ingredients, clear: () => write({ ingredients: '' }) } : null,
  ].filter((item): item is { label: string; clear: () => void } => Boolean(item));
  const quick = (label: string, icon: IconName, on: boolean, onPress: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={on ? `${label}, selected` : label} onPress={onPress} style={({ pressed }: { pressed: boolean }) => ({ minHeight: 44, borderRadius: 999, backgroundColor: on ? colors.accentFill : pressed ? '#D7E0C6' : colors.accentSoft, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 })}>{on ? <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>✓</Text> : <Icon name={icon} size={15} color={colors.text} />}<Text style={{ color: on ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{label}</Text></Pressable>;
  // The dish's countries and other names tell the assistant which version of the dish to write.
  const [writingDish, setWritingDish] = useState('');
  const draftDish = (dish: { name: string; countries?: string[]; aliases?: string[] }) => {
    const name = dish.name.trim();
    if (!name || writingDish) return;
    setWritingDish(name);
    setSaveError('');
    writePublicRecipe(name).then((recipe) => router.push(`/home/recipe/${recipe.id}`)).catch((error) => {
      setWritingDish('');
      setSaveError(error instanceof Error ? error.message : 'A recipe could not be written.');
    });
  };
  useEffect(() => {
    if (pickedDish?.name) draftDish(pickedDish);
  }, [pickedDish?.name]);
  useEffect(() => {
    if (missingPublished && exactDish?.name && !willWrite) draftDish(exactDish);
  }, [missingPublished, exactDish?.name, willWrite]);
  const openRecipe = (recipe: Recipe) => {
    if (recipe.source === 'historical') { draftDish({ name: archiveDishName(recipe) }); return; }
    const returnTo = `/explore?${new URLSearchParams({ q: query, mode: 'all', country, cuisine, sort, time: String(time || ''), meal, diet, avoid, creator, ai, tested, difficulty, source, ingredients }).toString()}`;
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem('cuisine:returnTo', returnTo);
    router.push({ pathname: '/home/recipe/[id]', params: { id: recipe.id, returnTo: encodeURIComponent(returnTo) } });
  };
  const aiRecipes = results.recipes.filter((recipe) => recipe.aiAssisted || recipe.source === 'generated');
  const aiListed = aiRecipes.length;
  const aiLabels = [...new Set(aiRecipes.map((recipe) => recipe.validation?.label).filter(Boolean))];
  const aiStatus = aiLabels.length === 1 ? aiLabels[0] : 'AI-generated and not kitchen-tested';
  const cookRecipe = (recipe: Recipe) => { if (recipe.source === 'historical') { draftDish({ name: archiveDishName(recipe) }); return; } router.push(cookHref(recipe.id, undefined, recipe.servings)); };
  const searching = Boolean(query.trim());
  return <Page wide bare title={searching ? 'Search recipes' : 'Explore'}>
    {searching ? null : <View style={{ gap: 8, paddingTop: 8, paddingBottom: 4, width: '100%', maxWidth: 1080, alignSelf: 'center' }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: split ? 44 : 32, lineHeight: split ? 50 : 38, letterSpacing: -0.8 }}>A world of flavors.</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24 }}>Find familiar favorites or something new.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Choice label="Recipes" selected onPress={() => write({ mode: 'all' })} />
        <Choice label="Countries" selected={false} onPress={() => router.push('/home/atlas')} />
        <Choice label="Occasions" selected={false} onPress={() => router.push('/home/occasions')} />
        <Choice label="Clips" selected={false} onPress={() => router.push('/home/discover')} />
        <Choice label="Community" selected={false} onPress={() => router.push('/challenges/feed')} />
      </View>
    </View>}
    <View style={{ minHeight: 56, borderRadius: 999, borderWidth: 0, paddingLeft: 18, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
      <Icon name="search" color={searchOn ? colors.accent : colors.textMuted} />
      <TextInput value={query} onFocus={()=>{setSuggestionFocus(true);setSearchOn(true);}} onBlur={()=>setSearchOn(false)} onChangeText={(value) => { setQuery(value); if (!(country || cuisine || time || diet || filtersActive(picked) || difficulty || meal || source || ingredients.trim())) setBrowse(false); setSuggestionFocus(true); setActiveSuggestion(-1); }} onKeyPress={event=>{const key=event.nativeEvent.key;if(key==='ArrowDown'||key==='ArrowUp'){event.preventDefault();setActiveSuggestion(old=>suggestKeys(key,old,dishSuggest.rows.length));}else if(key==='Escape'){setSuggestionFocus(false);} }} onSubmitEditing={() => {const hit=showSuggestions&&activeSuggestion>=0?dishSuggest.rows[activeSuggestion]:submittedDishHit(query,dishSuggest.data,dishSuggest.rows);if(hit){setSuggestionFocus(false);router.push(hitHref(hit, query) as never);}else write({ q: query });}} accessibilityRole="combobox" aria-autocomplete="list" aria-expanded={showSuggestions}  returnKeyType="search" autoCorrect={false} maxLength={120} accessibilityLabel="Search any dish, cuisine or ingredient" placeholder="Dish, ingredient, or idea..." placeholderTextColor={colors.textMuted} style={{ flex: 1, minWidth: 0, minHeight: 54, color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 16, outlineStyle: 'none' } as object} />
      {query.trim() ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => write({ q: '', mode: (country || cuisine || time || diet || filtersActive(picked) || difficulty || meal || source || ingredients.trim()) ? 'all' : '' })} style={{ minWidth: 44, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" color={colors.textMuted} /></Pressable> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Ask Cuisine by voice" onPress={() => { if (!openAssistant({ text: query.trim(), listen: true })) router.push({ pathname: '/home/assistant', params: { voice: '1', ...(query.trim() ? { q: query.trim() } : {}) } }); }} style={{ width: 44, height: 44, marginRight: 6, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentFill }}><Icon name="mic" size={18} color={colors.onAccent} /></Pressable>
    </View>
    {showSuggestions?<DishDropdown query={query} data={dishSuggest.data} rows={dishSuggest.rows} loading={dishSuggest.loading} error={dishSuggest.error} active={activeSuggestion} onFill={(name)=>{setQuery(name);setActiveSuggestion(-1);setSuggestionFocus(true);}} onClose={()=>setSuggestionFocus(false)} onSearchRecipes={(q)=>write({ q })}/>:null}
    {(pickedIngredients.length||(suggestionFocus&&ingredientSuggestions.length))?<View style={{width:'100%',maxWidth:720,alignSelf:'center',gap:8}}><Text style={muted}>Check the ingredients you want in the recipe.</Text>{[...pickedIngredients.map((label)=>({id:`picked:${label.toLowerCase()}`,label})),...(suggestionFocus?ingredientSuggestions:[]).filter((item)=>!ingredientOn(item.label)).map((item)=>({id:item.id,label:item.label}))].map((item)=><Pressable key={item.id} accessibilityRole="checkbox" aria-checked={ingredientOn(item.label)} accessibilityState={{checked:ingredientOn(item.label)}} accessibilityLabel={`${item.label}, ingredient`} onPress={()=>toggleIngredient(item.label)} style={{minHeight:48,borderRadius:14,borderWidth:1,borderColor:ingredientOn(item.label)?colors.accent:colors.line,backgroundColor:ingredientOn(item.label)?colors.accentSoft:colors.surface,paddingHorizontal:14,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{color:ingredientOn(item.label)?colors.accent:colors.textMuted,fontFamily:'Figtree_700Bold',width:18}}>{ingredientOn(item.label)?'✓':'○'}</Text><Text style={ink}>{item.label}</Text></Pressable>)}</View>:null}
    {/* Explore's start page has its own pantry section, so this link only shows with a search or filter. */}
    {active ? <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center', alignItems: 'flex-start' }}>
      <ActionLink icon="basket" title="Cook with my pantry" tint={colors.accentSoft} iconColor={colors.accent} onPress={() => router.push('/home/ingredients-discovery?pantry=1')} chevron />
    </View> : null}
    {/* On phones the filters scroll in one row instead of wrapping into a block of chips. */}
    {!active ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%', maxWidth: 1080, alignSelf: 'center' }}>
      {quick('Explore food by country', 'explore', false, () => router.push('/home/atlas'))}
      {quick('Vegetarian', 'leaf', false, () => write({ diet: 'vegetarian' }))}
      {quick('Under 30 min', 'clock', false, () => write({ time: '30' }))}
      {quick('Breakfast', 'sun', false, () => write({ meal: 'breakfast' }))}
      {quick('All filters', 'filter', false, () => setFilters(true))}
    </View> : null}
    {active ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%', maxWidth: 1080, alignSelf: 'center' }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: filters }} onPress={() => setFilters(true)} style={[pill, { flexDirection: 'row', gap: 8, alignItems: 'center' }]}><Icon name="filter" size={16} color={colors.text} /><Text style={ink}>Filters</Text></Pressable>
      {quick('Breakfast', 'sun', meal === 'breakfast', () => write({ meal: meal === 'breakfast' ? '' : 'breakfast' }))}
      {quick('Lunch', 'sun', meal === 'lunch', () => write({ meal: meal === 'lunch' ? '' : 'lunch' }))}
      {quick('Dinner', 'moon', meal === 'dinner', () => write({ meal: meal === 'dinner' ? '' : 'dinner' }))}
      {quick('30 min or less', 'clock', time === 30, () => write({ time: time === 30 ? '' : '30' }))}
      {quick('Vegetarian', 'leaf', dietList.includes('vegetarian'), () => write({ diet: toggleIn(dietList, 'vegetarian').join(',') }))}
    </View> : null}
    <View style={{ width: '100%', gap: 14 }}>
    <Modal visible={filters} transparent animationType="fade" onRequestClose={() => setFilters(false)}><View style={{ flex: 1, backgroundColor: 'rgba(15,25,20,0.45)', justifyContent: 'center', alignItems: 'center', padding: 20 }}><View accessibilityViewIsModal style={{ width: '100%', maxWidth: 620, maxHeight: '90%', backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden' }}><View style={{ padding: 20, borderBottomWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={heading}>Refine your recipes</Text><Pressable accessibilityRole="button" accessibilityLabel="Close filters" onPress={() => setFilters(false)} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" color={colors.text} /></Pressable></View><ScrollView contentContainerStyle={{ padding: 24 }}><View style={{ gap: 18 }}>
      <Text style={ink}>Country or tradition</Text>
      <Pressable accessibilityRole="button" onPress={openDirectory} style={field}><Text style={ink}>{countryLabel || 'All countries'} ▾</Text></Pressable>
      <TextInput accessibilityLabel="Filter country, cuisine, region, or tradition" value={cuisineQuery} onChangeText={setCuisineQuery} onSubmitEditing={() => cuisineQuery.trim() && applyClassification(cuisineQuery)} placeholder="Search countries and traditions" placeholderTextColor={colors.textMuted} style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.text }} />
      {cuisineQuery.trim() && !ambiguousCongo ? <Pressable accessibilityRole="button" onPress={() => applyClassification(cuisineQuery)} style={pill}><Text style={{ ...ink, color: colors.accent }}>Apply “{cuisineQuery.trim()}” →</Text></Pressable> : null}
      {ambiguousCongo ? <View style={{ gap: 8 }}><Text style={ink}>Which country?</Text>{['Republic of the Congo', 'Democratic Republic of the Congo'].map(name => <Pressable key={name} accessibilityRole="button" onPress={() => applyClassification(name)} style={pill}><Text style={{ ...ink, color: colors.accent }}>{name}</Text></Pressable>)}</View> : null}
      {matches.filter(name => name.toLowerCase() !== 'congo').map((name) => <Pressable key={name} accessibilityRole="button" accessibilityLabel={dishOnly.has(name) ? `${name}. Dishes, no written recipes yet` : name} style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => dishOnly.has(name) ? router.push(`/home/dishes?q=${encodeURIComponent(name)}` as never) : applyClassification(name)}><Text style={{ ...ink, color: colors.accent }}>{name}{dishOnly.has(name) ? <Text style={muted}> · dishes, no recipes yet</Text> : null}</Text></Pressable>)}
      <Text style={ink}>Meal</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{['', 'breakfast', 'lunch', 'dinner'].map(value => <Choice key={value} label={value ? value[0].toUpperCase() + value.slice(1) : 'Any'} selected={meal === value} onPress={() => write({ meal: value })} />)}</View>
      <Text style={ink}>Cooking time</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[0, 15, 30, 60].map(value => <Choice key={value} label={value ? `${value} min or less` : 'Any time'} selected={time === value} onPress={() => write({ time: String(value || '') })} />)}</View>
      <Text style={ink}>Recipe creator</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Choice label="Anyone" selected={!creator} onPress={() => write({ creator: '' })} /><Choice label="Community cooks" selected={creator === 'community'} onPress={() => write({ creator: 'community' })} /><Choice label="Verified chefs" selected={creator === 'chef'} onPress={() => write({ creator: 'chef' })} /></View>
      <Text style={muted}>A cook is a verified chef only after their credentials are reviewed.</Text>
      <Text style={ink}>AI-generated recipes</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Choice label="Include" selected={!ai} onPress={() => write({ ai: '' })} /><Choice label="Exclude" selected={ai === 'exclude'} onPress={() => write({ ai: 'exclude' })} /></View>
      <Text style={ink}>Kitchen-tested</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Choice label="Any recipe" selected={!tested} onPress={() => write({ tested: '' })} /><Choice label="Only kitchen-tested" selected={tested === '1'} onPress={() => write({ tested: '1' })} /></View>
      <Text style={muted}>Kitchen-tested means someone cooked it and recorded the test. It is separate from who wrote the recipe.</Text>
      <Text style={ink}>Sort by</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[{ value: 'relevance', label: query.trim() ? 'Best match' : 'Browse order' }, { value: 'fastest', label: 'Fastest' }, { value: 'alphabetical', label: 'A–Z' }].map((item) => <Choice key={item.value} label={item.label} selected={sort === item.value} onPress={() => write({ sort: item.value })} />)}</View>
      <Text style={ink}>Ingredients to include</Text>
      <Pressable accessibilityRole="button" onPress={()=>{setFilters(false);router.push('/home/ingredients-discovery');}}><Text style={{...muted,color:colors.accent}}>Have ingredients already? Cook with ingredients →</Text></Pressable>
      <TextInput accessibilityLabel="Find an ingredient" value={ingredientFind} onChangeText={setIngredientFind} maxLength={80} placeholder="Type an ingredient, then check it" placeholderTextColor={colors.textMuted} style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.text }} />
      {pickedIngredients.map((label)=><Pressable key={`filter-${label}`} accessibilityRole="checkbox" aria-checked={true} accessibilityState={{checked:true}} onPress={()=>toggleIngredient(label)} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{color:colors.accent,fontFamily:'Figtree_700Bold',width:18}}>✓</Text><Text style={ink}>{label}</Text></Pressable>)}
      {searchSuggestions(ingredientFind,data?.recipes||[],8).filter((item)=>item.kind==='ingredient'&&!ingredientOn(item.label)).map((item)=><Pressable key={item.id} accessibilityRole="checkbox" aria-checked={false} accessibilityState={{checked:false}} onPress={()=>toggleIngredient(item.label)} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{color:colors.textMuted,fontFamily:'Figtree_700Bold',width:18}}>○</Text><Text style={ink}>{item.label}</Text></Pressable>)}
      <Text style={muted}>A checked ingredient must be listed in the recipe.</Text>
      <Text style={ink}>Dietary preference</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Choice label="Any diet" selected={!dietList.length} onPress={() => write({ diet: '' })} />{DIET_CHOICES.map((choice) => <Choice key={choice.key} multi label={choice.label} selected={dietList.includes(choice.key)} onPress={() => write({ diet: toggleIn(dietList, choice.key).join(',') })} />)}</View>
      {dietList.length ? <View style={{ gap: 4 }}>{dietList.map((key) => <Text key={key} style={muted}><Text style={ink}>{dietTitle(key)}.</Text> {DIET_CHOICES.find((choice) => choice.key === key)?.note}</Text>)}</View> : <Text style={muted}>Pick as many as you need. A recipe has to meet every one.</Text>}
      {dietList.some((key) => key === 'low-carb' || key === 'high-protein') ? <Text style={muted}>{NUTRITION_NOTICE}</Text> : null}
      <Text style={ink}>Ingredients to avoid</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{AVOID_CHOICES.map((choice) => <Choice key={choice.key} multi label={choice.label} selected={picked.avoid.includes(choice.key)} onPress={() => write({ avoid: toggleIn(picked.avoid, choice.key).join(',') })} />)}</View>
      <Text style={muted}>{AVOID_NOTICE}</Text>
      <Text style={ink}>Skill level</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{['', 'Easy', 'Medium', 'Hard'].map((value) => <Choice key={value} label={value || 'Any level'} selected={difficulty === value} onPress={() => write({ difficulty: value })} />)}</View>
      <Text style={muted}>Filters combine, and every one you choose has to be met. Results follow the written ingredients and method. This is not a certification.</Text>
      <Pressable accessibilityRole="button" onPress={() => write({ country: '', cuisine: '', time: '', meal: '', diet: '', avoid: '', creator: '', ai: '', tested: '', difficulty: '', source: '', ingredients: '' })} style={pill}><Text style={ink}>Clear filters</Text></Pressable>
    </View></ScrollView><View style={{ padding: 20, borderTopWidth: 1, borderColor: colors.line }}><Pressable accessibilityRole="button" disabled={ambiguousCongo} accessibilityState={{disabled:ambiguousCongo}} onPress={() => { if (cuisineQuery.trim()) applyClassification(cuisineQuery); setFilters(false); setBrowse(true); }} style={{ minHeight: 50, borderRadius: 14, backgroundColor: ambiguousCongo ? colors.line : colors.accentFill, alignItems: 'center', justifyContent: 'center' }}><Text style={{ ...ink, color: ambiguousCongo ? colors.text : colors.onAccent }}>Show recipes →</Text></Pressable></View></View></View></Modal>
    {understood.q !== query.trim() && query.trim() ? <Text style={muted}>Searching for {understood.q || 'recipes'}{Number(understood.time) > 0 ? ` · ${understood.time} min or less total` : ''}</Text> : null}
    {/* With nothing typed or filtered, Explore starts from the cook's pantry and every dish by cuisine. */}
    {!active ? <ExploreKitchen /> : <Status loading={pending} loadingLabel={query.trim() ? 'Searching recipes…' : undefined} error={error ? "Couldn't load recipes. Check your connection and try again." : source === 'community' && data?.communityUnavailable ? "Couldn't load community recipes. Please try again." : ''} onRetry={reload}>
      {data?.communityUnavailable ? <Text style={muted}>Community recipes couldn't be loaded. <Text onPress={reload} style={{ color: colors.accent }}>Try again</Text></Text> : null}
      {chips.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{chips.map((item) => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={`Remove ${item.label}`} onPress={item.clear} style={{ minHeight: 36, borderRadius: 999, backgroundColor: colors.warningSoft, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={{ color: colors.warning, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{item.label}</Text><Text style={{ color: colors.warning, fontFamily: 'Figtree_600SemiBold' }}>×</Text></Pressable>)}</View> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><Text accessibilityRole="header" style={{ ...heading, flex: 1 }}>{resultTitle}</Text></View>
      {leftOut.length ? <Pressable accessibilityRole="link" onPress={() => router.push('/profile/life')} style={{ gap: 4, padding: 12, borderRadius: 14, backgroundColor: colors.warningSoft }}><Text style={{ ...ink, color: colors.warning }}>Left out for your household · {leftOut.length}</Text><Text style={muted}>{leftOut.slice(0, 3).map((item) => `${item.title}: ${item.reason}`).join(' ')}{leftOut.length > 3 ? ` +${leftOut.length - 3} more.` : ''} Only written ingredient names are checked; this is not an allergy-safe label.</Text></Pressable> : null}
      {data?.corrected ? <Text style={muted}>Showing results for <Text style={ink}>{data.corrected}</Text>. <Text accessibilityRole="link" onPress={() => write({ q: `"${data.asked || query}"` })} style={{ ...ink, color: colors.accent }}>Search for “{data.asked || query}” instead</Text></Text> : null}
      {data?.writtenCatalog ? <Text style={muted}>Showing the Cuisine recipes saved in the app. The wider catalog could not be reached.</Text> : null}
      {results.ignored?.length ? <Text style={muted}>Cuisine cannot check {results.ignored.map((word: string) => `“${word}”`).join(', ')} against a recipe, so {results.ignored.length > 1 ? 'those words were' : 'that word was'} not applied. Time, meal, and the foods you named were.</Text> : null}
      {understood.unsupportedConstraints.length ? <Text accessibilityRole="alert" style={muted}>Diet exclusions such as “not vegan” are not supported in this search. No matching recipes or AI draft will be supplied for that request. Reword your request or select a positive dietary filter.</Text> : null}
      {query.trim().startsWith('@') ? <PeopleFinder embedded hideEmpty={Boolean(results.recipes.length || family)} initialQuery={query.trim()} /> : null}
      {family ? <Text style={muted}>{family.summary}</Text> : !previewing && !missingPublished ? <Text style={muted}>{generated.ready ? `A recipe option is available below. Check its source and review status before cooking.` : generatedShown ? `No published Cuisine recipe matches ${quoted || 'this search'}. A recipe is being written for this search.` : `${(data?.corrected ? '' : (resultLine || `${publishedCount} ${publishedCount === 1 ? 'recipe matches' : 'recipes match'}${[quoted, filterLabel].filter(Boolean).join(' · ') ? ` ${[quoted, filterLabel].filter(Boolean).join(' · ')}` : ''}`)).replace(/\.$/, '')}${data?.corrected ? '' : '.'}${aiListed ? (/[.!?]$/.test(String(aiStatus)) ? ` ${aiStatus}` : ` ${aiListed === results.recipes.length && !results.hasMore ? (aiListed === 1 ? 'It is' : 'They are') : `${aiListed} on this page ${aiListed === 1 ? 'is' : 'are'}`} ${aiStatus}.`) : ''}${otherUnwritten.length - bookNames ? ` ${otherUnwritten.length - bookNames} documented ${otherUnwritten.length - bookNames === 1 ? 'dish has' : 'dishes have'} no written recipe yet.` : ''}${bookNames ? ` ${bookNames} ${bookNames === 1 ? 'name comes' : 'names come'} from public-domain books. ${bookNames === 1 ? 'It is a name' : 'They are names'}, not a tested recipe.` : ''}${unrecorded.length ? ` ${unrecorded.length} more ${unrecorded.length === 1 ? 'dish is' : 'dishes are'} in this country and ${unrecorded.length === 1 ? 'is' : 'are'} not marked as ${meal || 'this meal'}.` : ''}`}</Text> : null}
      {regional ? <RegionalVersions initial={regional} query={query.trim()} params={{ country, diet, avoid, creator, ai, tested, time: time ? String(time) : '', meal, difficulty }} /> : null}
      {family ? <DishFamily family={family} onDraft={(member) => { if (member.place) { setWritingDish(`${member.place} ${member.query}`); writePublicRecipe(member.query, { place: member.place }).then(recipe => router.push(`/home/recipe/${recipe.id}`)).catch((error) => setSaveError(error instanceof Error ? error.message : 'A recipe could not be written.')); } else draftDish({ name: member.name }); }} /> : null}
      {writingDish ? <Text accessibilityLiveRegion="polite" style={muted}>Writing {writingDish}. The recipe is labeled AI-generated and is not a tested kitchen method.</Text> : null}
      {!family && (browse || willWrite) && query.trim() && (!source || source === 'generated') ? <GeneratedDish query={dishQuery} enabled={willWrite} onState={onGenerated} /> : null}
      {family && results.recipes.length ? <Text style={ink}>Recipes already written</Text> : null}
      {saveError ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error, fontFamily: 'Figtree_400Regular' }}>{saveError}</Text> : null}
      {!showSuggestions && previewing && (results.completions || []).length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{results.completions.map((name) => <Pressable key={name} accessibilityRole="button" accessibilityLabel={`Search ${name}`} onPress={() => write({ q: name })} style={pill}><Text style={{ ...ink, color: colors.accent }}>{name}</Text></Pressable>)}</View> : null}
      {listedRecipes.length ? previewing ? <View style={{ gap: 8 }}>{tiers.map((group) => <View key={group.tier || 'all'} style={{ gap: 8 }}>{group.tier ? <View accessibilityRole="header"><Text style={{ ...ink, fontFamily: 'Figtree_700Bold' }}>{group.title}</Text><Text style={muted}>{group.note}</Text></View> : null}{group.recipes.map((recipe) => <ResultRow key={recipe.id} title={recipe.title} lines={[[mealExperience(recipe).label, recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · '), recipeSourceLine(recipe)]} accent={rowNote(recipe)} action={recipe.source === 'historical' ? 'Draft' : 'Open'} onPress={() => openRecipe(recipe)} />)}</View>)}<Pressable accessibilityRole="button" onPress={() => setBrowse(true)} style={pill}><Text style={{ ...ink, color: colors.accent }}>See all results →</Text></Pressable></View> : <View style={{ gap: 18 }}>{tiers.map((group) => <View key={group.tier || 'all'} style={{ gap: 10 }}>{group.tier ? <View accessibilityRole="header" style={{ gap: 2 }}><Text style={{ ...ink, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{group.title}</Text><Text style={muted}>{group.note}</Text></View> : null}<RecipeGrid recipes={group.recipes} base="/home/recipe" pageKey={`${pageKey}${group.tier ? `:${group.tier}` : ''}`} noteFor={rowNote} columns={split ? 3 : width >= 720 ? 2 : 1} savedIds={savedIds} onSave={toggleSave} onCook={cookRecipe} onOpen={openRecipe} /></View>)}</View> : null}
      {/* Nothing fits the time limit: one short way out, without loosening the filter silently. */}
      {time > 0 && !pending && !results.recipes.length ? <View style={{ gap: 10 }}>
        <Text style={ink}>No recipe in the current catalog fits {time} minutes{country ? ` for ${countryLabel}` : cuisine ? ` for ${cuisine}` : ''}.</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {time < 60 ? <Pressable accessibilityRole="button" onPress={() => write({ time: '60' })} style={pill}><Text style={ink}>Up to 60 minutes</Text></Pressable> : time < 120 ? <Pressable accessibilityRole="button" onPress={() => write({ time: '120' })} style={pill}><Text style={ink}>Up to 2 hours</Text></Pressable> : null}
          <Pressable accessibilityRole="button" onPress={() => write({ time: '' })} style={pill}><Text style={ink}>Remove time limit</Text></Pressable>
          {country || cuisine ? <Pressable accessibilityRole="button" onPress={() => setFilters(true)} style={pill}><Text style={ink}>Change cuisine</Text></Pressable> : null}
        </View>
      </View> : null}
      {time > 0 && longer.length && !showLonger ? <Pressable accessibilityRole="button" onPress={() => setShowLonger(true)} style={pill}><Text style={ink}>Show {longer.length} {longer.length === 1 ? 'recipe' : 'recipes'} over {time} min</Text></Pressable> : null}
      {time > 0 && showLonger && longer.length ? <Section title={`Over ${time} minutes`} note="These are not in the matching count. Their total time, including waiting, is above the limit." items={longer.slice(0, 3)} resetKey={pageKey} render={(recipe: Recipe) => <ResultRow key={recipe.id} title={recipe.title} lines={[[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · '), recipeSourceLine(recipe)]} onPress={() => openRecipe(recipe)} />} /> : null}
      {!results.recipes.length && results.excluded.some((recipe: Recipe) => !longer.some(item => item.id === recipe.id)) ? <Section title={meal ? `Not marked as ${meal}` : 'Left out by the current filters'} note={`These recipes match ${quoted || 'this search'}. ${meal ? `They are not marked as ${meal}, so they stay out of the count above.` : 'The filters above leave them out.'}`} items={results.excluded.filter((recipe: Recipe) => !longer.some(item => item.id === recipe.id)).slice(0, 3)} resetKey={pageKey} render={(recipe: Recipe) => <ResultRow key={recipe.id} title={recipe.title} lines={[[recipe.cuisine, (recipe.meals || []).length ? (recipe.meals || []).join(', ') : 'meal not marked', cardTime(recipe)].filter(Boolean).join(' · '), recipeSourceLine(recipe)]} onPress={() => openRecipe(recipe)} />} /> : null}
      {linked.length ? <Section title="Recipe available" note="These dishes match this search. The written recipe is cooked in another country that shares the dish." items={linked} resetKey={pageKey} render={(dish: { name: string; recipeId?: string; countries?: string[] }) => <ResultRow key={dish.name} title={dish.name} lines={[(dish.countries || []).join(' · '), country ? `No ${countryLabel} recipe yet · see versions` : 'See versions and recipes']} onPress={() => router.push(`/home/dish/${encodeURIComponent((dish as { id?: string }).id || dish.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))}${country ? `?country=${encodeURIComponent((countryByCode(country) || matchCountry(country))?.code || country)}` : ''}` as never)} />} /> : null}
      {pickedDish ? <View style={{ gap: 10, padding: 22, borderRadius: 22, backgroundColor: colors.surfaceSoft }}><Text accessibilityLiveRegion="polite" style={heading}>{writingDish ? `Preparing ${pickedDish.name}` : pickedDish.name}</Text><Text style={muted}>{(pickedDish.countries || []).join(', ') || 'Country not recorded'}.{pickedDish.source === 'wikipedia' ? ' The name comes from the English Wikipedia cuisine page. It is not a recipe.' : ''} {writingDish ? 'Writing an AI-assisted draft. It will be labeled, and it is not kitchen-tested.' : saveError || 'A stored recipe was not found, so Cuisine is preparing one for this dish.'}</Text>{saveError && !writingDish ? <Pressable accessibilityRole="button" onPress={() => draftDish(pickedDish)} style={pill}><Text style={{ ...ink, color: colors.accent }}>Try again</Text></Pressable> : null}</View> : null}
      {otherUnwritten.length ? <View style={{ gap: 8 }}><Text style={ink}>More dishes to explore</Text><Text style={muted}>{otherUnwritten.length} more {otherUnwritten.length === 1 ? 'dish matches' : 'dishes match'} this search. Choose one to get a recipe.</Text>{otherUnwritten.slice(0, dishLimit).map((dish) => <DishRow key={`${dish.source || 'dish'}-${dish.name}`} dish={dish} onPress={() => setPickedDish(dish)} note={dish.source === 'wikipedia' ? 'Documented dish · recipe on request' : dish.source === 'historical' ? 'Documented dish · recipe on request' : dish.source === 'wikidata' ? 'Documented dish · recipe on request'   : 'Recipe on request'} />)}{otherUnwritten.length > dishLimit ? <Pressable accessibilityRole="button" onPress={() => setDishLimit((value) => value + 120)} style={pill}><Text style={ink}>Show more dishes · {otherUnwritten.length - dishLimit} remaining</Text></Pressable> : null}</View> : null}
      {unrecorded.length ? <View style={{ gap: 8 }}><Text style={ink}>Meal not recorded</Text><Text style={muted}>These dishes belong to this search. Cuisine has not marked them as {meal || 'this meal'}, so they are not counted as {meal || 'that meal'}.</Text>{unrecorded.slice(0, dishLimit).map((dish) => <DishRow key={dish.name} dish={dish} onPress={() => setPickedDish(dish)} note={dish.source === 'wikidata' ? 'Wikidata · CC0 · meal not recorded' : 'Meal not recorded · no written recipe yet'} />)}{unrecorded.length > dishLimit ? <Pressable accessibilityRole="button" onPress={() => setDishLimit((value) => value + 48)} style={pill}><Text style={ink}>Show more dishes · {unrecorded.length - dishLimit} remaining</Text></Pressable> : null}</View> : null}
      {missingPublished && exactDish && !willWrite ? <View style={{ gap: 10, padding: 22, borderRadius: 22, backgroundColor: colors.surfaceSoft }}>
        <Text style={heading}>{exactDish.name}{(exactDish.countries || []).length ? ` · ${(exactDish.countries || []).join(', ')}` : ''}</Text>
        {exactDish.summary ? <Text style={muted}>{exactDish.summary}</Text> : null}
        <Text accessibilityLiveRegion="polite" style={muted}>{writingDish ? `Preparing ${exactDish.name}. AI-assisted. Not kitchen-tested.` : saveError || 'No stored recipe yet. Cuisine is preparing an AI-assisted draft for this dish.'}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {saveError && !writingDish ? <Pressable accessibilityRole="button" onPress={() => draftDish(exactDish)} style={pill}><Text style={{ ...ink, color: colors.accent }}>Try again</Text></Pressable> : null}
          {(results.relatedDishes || []).length ? <Pressable accessibilityRole="button" onPress={() => write({ country: (matchCountry(exactDish.countries?.[0] || '') || countryByCode(exactDish.countries?.[0] || ''))?.code || country, q: '' })} style={pill}><Text style={ink}>Browse related dishes</Text></Pressable> : null}
        </View>
        {(results.relatedDishes || []).length ? <Section title="Related dishes" note="From the same part of the world. Different dishes, not other names for this one." items={results.relatedDishes} resetKey={pageKey} render={(dish: { name: string; countries?: string[]; recipeId?: string }) => <ResultRow key={dish.name} title={dish.name} lines={[(dish.countries || []).join(' · '), dish.recipeId ? 'Recipe in Cuisine' : 'Recipe on request']} action={dish.recipeId ? 'Open' : 'Draft'} onPress={() => dish.recipeId ? router.push(`/home/recipe/${dish.recipeId}` as never) : draftDish(dish)} />} /> : null}
      </View> : null}
      {(data?.adaptations || []).length ? <Section title="Simplified adaptation" note="This is a shorter version already in Cuisine. It is not the standard dish." items={data?.adaptations || []} resetKey={pageKey} render={(recipe: Recipe) => <ResultRow key={recipe.id} title={recipe.title} lines={[[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · '), 'Simplified adaptation']} action="Open" onPress={() => openRecipe(recipe)} />} /> : null}
      {plan?.fallback?.kind === 'choose' ? <View style={{ gap: 10 }}><Text style={ink}>{plan.fallback.reason}</Text>{(plan.fallback.choices || []).map((choice: { kind: string; name: string; label?: string; code?: string }) => <Pressable key={`${choice.kind}-${choice.name}`} accessibilityRole="button" accessibilityLabel={choice.label || choice.name} onPress={() => choice.kind === 'cuisine' ? write({ q: '', country: choice.code || '' }) : write({ q: choice.name })} style={pill}><Text style={ink}>{choice.label || choice.name}</Text></Pressable>)}</View> : null}
      {plan?.intent && (plan.intent.diet || plan.intent.meal || plan.intent.maximumMinutes || plan.intent.required?.length || plan.intent.excluded?.length || plan.intent.technique) ? <Text style={muted}>{[plan.intent.cuisine, plan.intent.meal, plan.intent.diet, plan.intent.maximumMinutes ? `under ${plan.intent.maximumMinutes} min` : '', plan.intent.technique, plan.intent.required?.length ? `with ${plan.intent.required.join(', ')}` : '', plan.intent.excluded?.length ? `without ${plan.intent.excluded.join(', ')}` : ''].filter(Boolean).join(' · ')}</Text> : null}
      {plan?.fallback?.kind === 'generate' && !results.recipes.length && !generated.failed ? <Text style={muted}>{plan.fallback.reason} It will be labeled {plan.fallback.label || 'AI-assisted'} and is not kitchen-tested.</Text> : null}
      {results.notice ? <Text style={muted}>{results.notice}</Text> : null}
      {(results.alternatives || []).length ? <Section title="Missing a requested food" note="These recipes do not include every food in this search. The missing food is named on each one." items={results.alternatives} resetKey={pageKey} render={(recipe: Recipe & { constraintNote?: string }) => <ResultRow key={recipe.id} title={recipe.title} lines={[recipe.constraintNote || 'Does not meet every requested food.', [recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ')]} action="Open" onPress={() => openRecipe(recipe)} />} /> : null}
      {(results.clarifications || []).length ? <View style={{ gap: 10 }}><Text style={ink}>{dishChoice ? 'Which dish did you mean?' : 'Which place did you mean?'}</Text>{results.clarifications.map((choice: { name: string; label?: string; code?: string; kind?: string; query?: string }) => <Pressable key={`${choice.kind}-${choice.code}-${choice.name}`} accessibilityRole="button" onPress={() => choice.kind === 'dish' ? write({ q: choice.query || choice.name }) : choice.kind === 'city' ? write({ q: choice.name }) : write({ q: '', country: choice.code || '' })} style={pill}><Text style={ink}>{choice.label || choice.name}</Text></Pressable>)}</View> : null}
      {results.geographic?.kind === 'city' ? <Text style={muted}>Dishes associated with {results.geographic.name}. Recipes below are from {results.geographic.countryName || 'that country'} and are not all local specialties. This is not every dish from there.</Text> : null}
      {!regional && !results.recipes.length && !(results.excluded || []).length && !generatedShown && !generated.failed && !missingPublished && !(results.clarifications || []).length ? <View style={{ gap: 14, padding: 22, borderRadius: 22, backgroundColor: colors.surfaceSoft }}>
        <Text style={heading}>No exact match yet.</Text><Text style={muted}>{[countryLabel || cuisine, meal].filter(Boolean).length ? `Keep ${[countryLabel || cuisine, meal].filter(Boolean).join(' and ')}, or broaden your search. Each choice below names the constraint it changes.` : query.trim() ? `No published recipe matches “${query.trim()}” yet. Cuisine can write an AI-assisted recipe for it.` : 'Published recipes will appear here as cooks add them.'}</Text>
        {source === 'community' ? <Pressable accessibilityRole="button" onPress={() => write({ source: '' })} style={pill}><Text style={ink}>Include all recipe sources</Text></Pressable> : null}
        {source === 'catalog' ? <Pressable accessibilityRole="button" onPress={() => write({ source: '' })} style={pill}><Text style={ink}>Include community recipes too</Text></Pressable> : null}
        {meal ? <Pressable accessibilityRole="button" onPress={() => write({ meal: '' })} style={pill}><Text style={ink}>Drop {meal}. Keep the rest of this search.</Text></Pressable> : null}
        {time ? <Pressable accessibilityRole="button" onPress={() => write({ time: '' })} style={pill}><Text style={ink}>Remove the {time}-minute limit. Keep the rest of this search.</Text></Pressable> : null}
        {country ? <Pressable accessibilityRole="button" onPress={() => write({ country: '' })} style={pill}><Text style={ink}>Search beyond {countryLabel}. Keep the rest of this search.</Text></Pressable> : null}
        {cuisine && !country ? <Pressable accessibilityRole="button" onPress={() => write({ cuisine: '' })} style={pill}><Text style={ink}>Search beyond {cuisine}. Keep the rest of this search.</Text></Pressable> : null}
        {(results.excluded || []).length ? null : results.suggestions.map((name) => <Pressable key={name} accessibilityRole="button" onPress={() => write({ q: name })} style={pill}><Text style={{ ...ink, color: colors.accent }}>Try {name}</Text></Pressable>)}
        {!results.recipes.length && !(results.excluded || []).length && (meal || time || country || cuisine) ? <Pressable accessibilityRole="button" onPress={() => draftDish({ name: ['A', meal || 'meal', quoted ? `matching ${quoted}` : '', country ? `from ${countryLabel}` : '', time ? `ready in ${time} minutes` : ''].filter(Boolean).join(' ') })} style={pill}><Text style={{ ...ink, color: colors.accent }}>Write a recipe for these filters</Text></Pressable> : null}
        {(results.related || []).length ? <Section title="Related recipes" note="Similar, but not the dish you searched for." items={results.related} resetKey={pageKey} render={(recipe: Recipe) => <ResultRow key={recipe.id} title={recipe.title} lines={[[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · '), recipe.source === 'historical' ? 'Recipe on request' : recipeSourceLine(recipe)]} action={recipe.source === 'historical' ? 'Draft' : 'Open'} onPress={() => openRecipe(recipe)} />} /> : null}
        {chips.filter(Boolean).length ? <Pressable accessibilityRole="button" onPress={() => write({ q: '', country: '', cuisine: '', time: '', meal: '', diet: '', avoid: '', creator: '', ai: '', tested: '', difficulty: '', source: '', ingredients: '', sort: 'relevance' })} style={pill}><Text style={ink}>Clear all and browse recipes</Text></Pressable> : null}
      </View> : null}
      {!previewing && (results.hasMore || index > 0) ? <ResultPager label="recipe results" page={{ index, pages: results.hasMore ? index + 2 : index + 1, previous: () => setPosition({ key: pageKey, index: Math.max(0, index - 1) }), next: () => { if (data?.nextCursor) cursors.current.set(`${pageKey}:${index + 1}`, data.nextCursor); setPosition({ key: pageKey, index: index + 1 }); } }} /> : null}
      {query.trim().startsWith('@') ? <Pressable accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => router.push({ pathname: '/challenges/feed', params: { lane: 'following', chef: query.trim().replace(/^@/, '') } })}><Text style={{ ...ink, color: colors.accent }}>Find cooks in Community →</Text></Pressable> : null}
    </Status>}
    {chips.filter(Boolean).length && active && !pending && !error && !results.recipes.length && !generatedShown ? <Pressable accessibilityRole="button" onPress={() => write({q:'',country:'',cuisine:'',time:'',diet:'',avoid:'',creator:'',ai:'',tested:'',difficulty:'',meal:'',source:'',ingredients:''})} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>Browse the catalog without these filters →</Text></Pressable> : null}
    </View>
  </Page>;
}

function DishRow({ dish, onPress, note }: { dish: { name: string; image?: string; imageCredit?: string; imageLabel?: string; countries?: string[] }; onPress: () => void; note: string }) {
  return <ResultRow title={dish.name} lines={[(dish.countries || []).join(' · '), note, dish.imageCredit || '']} image={dish.image} imageLabel={dish.imageLabel || `${dish.name}. Wikimedia Commons photograph.`} action="Draft" onPress={onPress} />;
}

// One look for every result list, so a recipe, a dish name and a related recipe read the same way.
// Nothing is clipped: titles and details wrap to as many lines as they need.
function ResultRow({ title, lines, accent, image, imageLabel, action = 'Open', onPress }: { title: string; lines: string[]; accent?: string; image?: string; imageLabel?: string; action?: 'Open' | 'Draft'; onPress: () => void }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const [hot, setHot] = useState(false);
  const shown = lines.filter(Boolean);
  const drafts = action === 'Draft';
  return <Pressable accessibilityRole="button" accessibilityLabel={`${drafts ? 'Get recipe for' : 'Open'} ${title}. ${[...shown, accent].filter(Boolean).join('. ')}`} onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => ({ minHeight: 72, padding: 12, gap: 12, borderRadius: 22, backgroundColor: pressed || hot ? '#D7E0C6' : colors.accentSoft, borderWidth: 0, flexDirection: 'row', alignItems: 'center', transform: [{ scale: pressed && !reduce ? 0.99 : 1 }] } as object)}>
    {image ? <Photo accessibilityLabel={imageLabel || title} uri={image} style={{ width: 84, height: 64, borderRadius: 12, backgroundColor: colors.surfaceSoft }} /> : <View style={{ width: 64, height: 64, borderRadius: 14, backgroundColor: hot ? colors.accentFill : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name={drafts ? 'sparkle' : 'book'} size={22} color={hot ? colors.onAccent : colors.accent} /></View>}
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 17, lineHeight: 22 }}>{title}</Text>
      {shown.map((text, index) => <Text key={`${index}:${text}`} style={{ color: colors.textMuted, fontFamily: index ? 'Figtree_400Regular' : 'Figtree_500Medium', fontSize: index ? 12 : 13, lineHeight: index ? 16 : 18 }}>{text}</Text>)}
      {accent ? <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 13, lineHeight: 18 }}>{accent}</Text> : null}
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, minHeight: 34, backgroundColor: hot ? colors.accentFill : colors.accentSoft }}>
      <Icon name={drafts ? 'sparkle' : 'chev'} size={14} color={hot ? colors.onAccent : colors.accent} />
      <Text style={{ color: hot ? colors.onAccent : colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>{drafts ? 'Get recipe' : action}</Text>
    </View>
  </Pressable>;
}

// Every match is reachable: long lists open in steps instead of being cut at a fixed number.
function Section<T>({ title, note, items, render, resetKey, step = 8 }: { title: string; note: string; items: T[]; render: (item: T) => React.ReactNode; resetKey: string; step?: number }) {
  const { colors } = useTheme();
  const [count, setCount] = useState(step);
  useEffect(() => { setCount(step); }, [resetKey, step]);
  const left = items.length - count;
  return <View style={{ gap: 8 }}>
    <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 19, lineHeight: 24 }}>{title} · {items.length}</Text>
    <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 21 }}>{note}</Text>
    {items.slice(0, count).map(render)}
    {left > 0 ? <Pressable accessibilityRole="button" onPress={() => setCount((value) => value + step * 3)} style={({ pressed }) => ({ alignSelf: 'flex-start', minHeight: 44, borderRadius: 999, paddingHorizontal: 18, justifyContent: 'center', borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.surfaceSoft : colors.surface })}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>Show {Math.min(left, step * 3)} more of {left}</Text></Pressable> : null}
  </View>;
}

function ActionLink({ icon, title, tint, iconColor, onPress, chevron }: { icon: IconName; title: string; tint: string; iconColor: string; onPress: () => void; chevron?: boolean }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const [hot, setHot] = useState(false);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: pressed ? colors.surface : tint, transform: [{ translateY: hot && !reduce ? -1 : 0 }], shadowColor: '#1A1D16', shadowOpacity: hot && !reduce ? 0.08 : 0, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } })}>
      <Icon name={icon} size={16} color={iconColor} />
      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{title}</Text>
      {chevron ? <View style={{ transform: [{ translateX: hot && !reduce ? 3 : 0 }] }}><Icon name="chev" size={16} color={colors.textMuted} /></View> : null}
    </Pressable>
  );
}
