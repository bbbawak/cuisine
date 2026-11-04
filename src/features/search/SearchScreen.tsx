import {useAutocomplete} from './Autocomplete';
import { DishDropdown, suggestKeys, useDishSuggest } from './DishSuggest';
import { hitHref } from '@/lib/dishSearch';
import {GeneratedDish} from './GeneratedDish';
import {relatedSearchNames,searchSuggestions,SearchSuggestion} from '../../../shared/search-suggestions';
import { type Recipe } from '@/lib/chefApi';
import { usePantryInventory } from './usePantryInventory';
import { ExploreKitchen } from './ExploreKitchen';
import { pantryReadiness } from '../../../shared/pantry-match';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, Pressable, Text, TextInput, View, Image, Linking, useWindowDimensions } from 'react-native';
import { Icon, IconName } from '@/kit/Icon';
import { kitchen } from '@/lib/kitchen';
import { blockedReason, type Life } from '@/lib/safety';
import { archiveDishName, Page, RecipeGrid, Status, Choice, useLoad } from '@/features/menu/ui';
import { matchCountry, countryByCode, cuisinePlace } from '../../../shared/world';
import { countryOf } from '../../../shared/cuisine';
import { parseSearchIntent } from '../../../shared/catalog-search';
import { shouldWriteGeneratedDish } from '../../../shared/generate-dish';
import { sameDish } from '../../../shared/recipe-pipeline';
import { nearSpelling } from '../../../shared/catalog-search';
import { writePublicRecipe } from '@/lib/writeRecipe';
import { recipeSourceLine } from '../../../shared/recipe-provenance';
import { ResultPager } from '@/kit/ResultPager';
import { loadCuisinePage, searchPublishedCatalog } from '@/lib/catalog';
import { cookHref } from '../../../shared/cook-flow';
import { cardTime } from '@/lib/time';
import { canonicalDiet, dietTitle, fitsDiet, fitsTime, prepFact } from '../../../shared/recipe-filters';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { useTheme } from '@/theme/ThemeProvider';

export function SearchScreen({ initialFilters = false }: { initialFilters?: boolean } = {}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const split = width >= 1024;
  const router = useRouter();
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [saveError, setSaveError] = useState('');
  const [searchOn, setSearchOn] = useState(false);
  const inventory = usePantryInventory();
  const params = useLocalSearchParams<{ q?: string; country?: string; sort?: string; cuisine?: string; time?: string; mode?: string; meal?: string; diet?: string; difficulty?: string; source?: string; ingredients?: string }>();
  const [query, setQuery] = useState(params.q || '');
  const [sort, setSort] = useState(params.sort || 'relevance');
  const [country, setCountry] = useState(params.country || '');
  const [cuisine, setCuisine] = useState(params.cuisine || '');
  const [time, setTime] = useState(Number(params.time) || 0);
  const [diet, setDiet] = useState(canonicalDiet(params.diet || ''));
  const [difficulty, setDifficulty] = useState(params.difficulty || '');
  const [meal, setMeal] = useState(params.meal || '');
  const [source, setSource] = useState(params.source || '');
  const [ingredients, setIngredients] = useState(params.ingredients || '');
  const [browse, setBrowse] = useState(initialFilters || params.mode === 'all');
  const [filters, setFilters] = useState(initialFilters);
  const [cuisineQuery, setCuisineQuery] = useState('');
  const [ingredientFind, setIngredientFind] = useState('');
  useEffect(() => { setQuery(params.q || ''); setCuisine(params.cuisine || ''); setCountry(params.country || ''); setSort(params.sort || 'relevance'); setTime(Number(params.time) || 0); setBrowse(initialFilters || params.mode === 'all'); setMeal(params.meal || ''); setDiet(canonicalDiet(params.diet || '')); setDifficulty(params.difficulty || ''); setSource(params.source || ''); setIngredients(params.ingredients || ''); }, [params.q, params.sort, params.country, params.cuisine, params.time, params.mode, params.meal, params.diet, params.difficulty, params.source, params.ingredients, initialFilters]);
  const active = Boolean(query.trim() || country || cuisine || time || diet || difficulty || meal || source || ingredients.trim());
  const idle = !active && !browse;
  const pageKey = JSON.stringify({ query, sort, country, cuisine, diet, time, difficulty, meal, source, ingredients, browse, filters });
  const [position, setPosition] = useState({ key: '', index: 0 });
  const index = position.key === pageKey ? position.index : 0;
  const [settled, setSettled] = useState(pageKey);
  const cursors = useRef(new Map<string, string>());
  useEffect(() => { const timer = setTimeout(() => setSettled(pageKey), 200); return () => clearTimeout(timer); }, [pageKey]);
  const load = useCallback(async () => {
    const state = JSON.parse(settled) as { query: string; sort: string; country: string; cuisine: string; diet: string; time: number; difficulty: string; meal: string; source: string; ingredients: string; browse: boolean; filters: boolean };
    const result = await searchPublishedCatalog({ q: state.query, sort: state.sort, country: state.country, cuisine: state.cuisine, diet: state.diet, time: state.time, difficulty: state.difficulty, meal: state.meal, source: state.source, ingredients: state.ingredients }, index, '', 12, cursors.current.get(`${settled}:${index}`) || '');
    return { ...result, requestKey: `${settled}:${index}` };
  }, [settled, index]);
  const { data, loading, error, reload } = useLoad(load);
  // Allergies, intolerances, diets and dislikes saved in Food and lifestyle are hard filters on results.
  const [life, setLife] = useState<Life | null>(null);
  useFocusEffect(useCallback(() => { reload(); let live = true; kitchen.saved().then((ids) => { if (live) setSavedIds(ids); }).catch(() => undefined); kitchen.life().then((value) => { if (live) setLife(value); }).catch(() => undefined); return () => { live = false; }; }, [reload]));
  const toggleSave = async (recipe: Recipe) => { const previous = savedIds; const next = previous.includes(recipe.id) ? previous.filter((id) => id !== recipe.id) : [...previous, recipe.id]; setSavedIds(next); setSaveError(''); try { await kitchen.saveSaved(next); } catch { setSavedIds(previous); setSaveError('Could not save that recipe. Please try again.'); } };
  const pending = loading || settled !== pageKey || (!error && data?.requestKey !== `${pageKey}:${index}`);
  const [suggestionFocus,setSuggestionFocus]=useState(!params.q);
  const [activeSuggestion,setActiveSuggestion]=useState(-1);
  const [fallbackError,setFallbackError]=useState('');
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
  const results = {...data, recipes:(data?.recipes||[]).filter((recipe) => (askedSearch || !leftOut.some((item) => item.id === recipe.id)) && fitsDiet(recipe, diet) && fitsTime(recipe, time)),suggestions:data?.suggestions||[],completions:data?.completions||[],related:(data?.related||[]).filter((recipe: Recipe) => fitsDiet(recipe, diet) && fitsTime(recipe, time)),excluded:data?.excluded||[],dishes:data?.dishes||[],hasMore:data?.hasMore||false,country:data?.country||null};
  const loadCuisines = useCallback(() => cuisineQuery.trim() && filters ? loadCuisinePage(cuisineQuery, '', 0, 8) : Promise.resolve({ entries: [], hasMore: false, communityUnavailable: false }), [cuisineQuery, filters]);
  const { data: directory } = useLoad(loadCuisines);
  const matches = [...new Set((directory?.entries || []).filter((entry) => cuisineQuery.trim() && entry.name.toLocaleLowerCase().includes(cuisineQuery.trim().toLocaleLowerCase())).map((entry) => entry.name))];
  const previewing = Boolean(query.trim() && !browse && !filters && !country && !cuisine && !time && !diet && !difficulty && !meal && !source && !ingredients.trim());
  const resetFilters = () => { setCountry(''); setSource(''); setIngredients(''); setCuisine(''); setTime(0); setDiet(''); setDifficulty(''); setMeal(''); setCuisineQuery(''); };
  const held = useRef({ q: query, country, cuisine, sort, time: String(time || ''), meal, diet, difficulty, source, ingredients });
  held.current = { q: query, country, cuisine, sort, time: String(time || ''), meal, diet, difficulty, source, ingredients };
  const write = (patch: { q?: string; country?: string; cuisine?: string; sort?: string; time?: string; meal?: string; diet?: string; difficulty?: string; source?: string; ingredients?: string; mode?: string }) => {
    const next = { ...held.current, mode: 'all', ...patch };
    held.current = { q: next.q, country: next.country, cuisine: next.cuisine, sort: next.sort || 'relevance', time: String(next.time || ''), meal: next.meal, diet: next.diet, difficulty: next.difficulty, source: next.source, ingredients: next.ingredients };
    setQuery(next.q); setCountry(next.country); setCuisine(next.cuisine); setSort(next.sort || 'relevance'); setTime(Number(next.time) || 0); setMeal(next.meal); setDiet(canonicalDiet(next.diet)); setDifficulty(next.difficulty); setSource(next.source); setIngredients(next.ingredients); setBrowse(next.mode === 'all'); setSuggestionFocus(false);
    router.setParams(next);
  };
  const ink = { color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 };
  const muted = { color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 23 };
  const heading = { color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 24 };
  const pill = { minHeight: 44, justifyContent: 'center' as const, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingHorizontal: 16 };
  const selectedCountry = countryByCode(country) || matchCountry(country);
  const understood = parseSearchIntent({ q: query, time });
  const countryLabel = selectedCountry?.code === 'CG' ? 'Republic of the Congo' : selectedCountry?.name || country;
  const ambiguousCongo = cuisineQuery.trim().toLowerCase() === 'congo';
  const applyClassification = (value: string) => { if (value.trim().toLowerCase() === 'congo') return; const place = matchCountry(value); if (place) { setCountry(place.code); setCuisine(''); } else { setCuisine(value.trim()); setCountry(''); } router.setParams({ sort, country: place?.code || '', cuisine: place ? '' : value.trim(), q: query, time: String(time || ''), diet, difficulty, meal, source, ingredients, mode: 'all' }); setCuisineQuery(''); setBrowse(true); };
  const openDirectory = () => { setFilters(false); router.push({ pathname: '/home/cuisines', params: { country, returnQ: query, time: String(time || ''), diet, difficulty, meal, source, ingredients } }); };
  // Each result compares the recipe with the saved pantry: what is missing by name, and how much is covered.
  const pantryNote=(recipe:Recipe)=>{if(inventory.loading)return 'Checking pantry…';if(inventory.error)return 'Pantry unavailable';if(!inventory.data?.stock.length)return 'Pantry not set up · recipe still shown';const review=pantryReadiness(recipe,inventory.data.stock,{assumeStaples:inventory.data.preferences.assumeStaples});const names=review.missing.map((line)=>line.name);const need=names.length?` · need ${names.slice(0,4).join(', ')}${names.length>4?` +${names.length-4} more`:''}`:'';const have=review.lines.filter((line)=>line.state==='available').length;return `${review.label}${need} · you have ${have} of ${review.lines.length}`;};
  const rowNote = (recipe: Recipe) => [prepFact(recipe), leftOut.find((item) => item.id === recipe.id)?.reason, inventory.data?.stock.length ? pantryNote(recipe) : ''].filter(Boolean).join(' · ');
  const droppedByFilter = (data?.recipes || []).filter((recipe) => !fitsDiet(recipe, diet) || !fitsTime(recipe, time)).length;
  const publishedCount = typeof data?.total === 'number' ? Math.max(0, data.total - droppedByFilter) : results.recipes.length;
  // "Named" compares titles with the words typed, so it is left out when the search was reworded ("african food" → Africa) or corrected.
  const reworded = understood.q.trim().toLowerCase() !== query.trim().toLowerCase() || Boolean(data?.corrected);
  const namedCount = typeof (data as { named?: number } | null)?.named === 'number' && query.trim() && !reworded ? (data as { named: number }).named : null;
  const longer = ((data?.longer || []) as Recipe[]).filter((recipe) => !blockedReason(recipe, life) && fitsDiet(recipe, diet) && !fitsTime(recipe, time));
  const catalogDishes = (results.dishes || []).filter((dish) => dish.name);
  const shownRecipeIds = new Set(results.recipes.map((recipe) => recipe.id));
  const linked = catalogDishes.filter((dish) => dish.recipeId && !shownRecipeIds.has(dish.recipeId));
  const unwritten = catalogDishes.filter((dish) => !dish.recipeId);
  const bookNames = unwritten.filter((dish) => dish.source === 'historical').length;
  const unrecorded = ((data?.unrecorded || []) as { name: string; recipeId?: string; image?: string; imageCredit?: string; source?: string; countries?: string[]; aliases?: string[] }[]).filter((dish) => dish.name && !(dish.recipeId && shownRecipeIds.has(dish.recipeId)));
  const [dishLimit, setDishLimit] = useState(48);
  const [showLonger, setShowLonger] = useState(false);
  useEffect(() => { setDishLimit(48); setShowLonger(false); }, [pageKey]);
  const [generated, setGenerated] = useState({ writing: false, ready: false, failed: false });
  const onGenerated = useCallback((state: { writing: boolean; ready: boolean; failed: boolean }) => { setGenerated((old) => old.writing === state.writing && old.ready === state.ready && old.failed === state.failed ? old : state); }, []);
  const askedDish = (understood.q || query).trim();
  const placeOnly = Boolean(matchCountry(askedDish) || (!/\s/.test(askedDish) && cuisinePlace(askedDish)));
  const dishListed = !pending && results.recipes.some((recipe) => recipe.source !== 'historical' && sameDish(askedDish, recipe.title));
  const spelledDish = (results.suggestions || []).some((name) => nearSpelling(askedDish, name));
  // A broad search (a region like "African food", or one with several recipes) is browsing, not a request for one dish.
  const broadSearch = results.recipes.length >= 2 || /^(africa|europe|asia|caribbean|mediterranean|middle east(ern)?|north america|south america|latin america|oceania)$/i.test(askedDish);
  const willWrite = !pending && !dishListed && !broadSearch && !spelledDish && !data?.corrected && browse && Boolean(askedDish) && (!source || source === 'generated') && !placeOnly && shouldWriteGeneratedDish(askedDish, { place: placeOnly, excluded: results.excluded.length > 0 || longer.length > 0, filtered: Boolean(time || diet || difficulty || meal || country || cuisine || ingredients.trim()) });
  const generatedShown = generated.ready || ((generated.writing || willWrite) && !generated.failed);
  const dietKey = canonicalDiet(diet);
  const filterLabel = [dietTitle(dietKey), meal, time ? `${time} min or less` : '', country ? countryLabel : '', cuisine].filter(Boolean).join(' · ');
  const field = { minHeight: 46, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, justifyContent: 'center' as const, backgroundColor: colors.surface };
  const quoted = query.trim() ? `“${query.trim()}”` : '';
  const sourceName = source === 'community' ? 'Community' : source === 'generated' ? 'AI-generated' : source === 'chef' ? 'Chefs' : source === 'catalog' ? 'Cuisine' : '';
  const resultTitle = previewing ? (results.recipes.length ? 'Matching recipes' : 'Suggestions') : quoted && meal ? `${meal[0].toUpperCase() + meal.slice(1)} recipes for ${quoted}` : quoted ? `Recipes for ${quoted}` : filterLabel ? `Recipes · ${filterLabel}` : country ? `${countryLabel} recipes` : sourceName ? `${sourceName} recipes` : 'Discover something delicious';
  const chips = [
    country ? { label: countryLabel, clear: () => write({ country: '' }) } : null,
    meal ? { label: meal[0].toUpperCase() + meal.slice(1), clear: () => write({ meal: '' }) } : null,
    time ? { label: `${time} min or less`, clear: () => write({ time: '' }) } : null,
    sourceName ? { label: sourceName, clear: () => write({ source: '' }) } : null,
    difficulty ? { label: difficulty, clear: () => write({ difficulty: '' }) } : null,
    dietKey ? { label: dietTitle(dietKey), clear: () => write({ diet: '' }) } : null,
    cuisine ? { label: cuisine, clear: () => write({ cuisine: '' }) } : null,
    ingredients.trim() ? { label: ingredients, clear: () => write({ ingredients: '' }) } : null,
  ].filter((item): item is { label: string; clear: () => void } => Boolean(item)).filter((item) => item.label.toLowerCase() !== meal);
  const quick = (label: string, icon: IconName, on: boolean, onPress: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={on ? `${label}, selected` : label} onPress={onPress} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ minHeight: 44, borderRadius: 999, borderWidth: on ? 1.5 : 1, borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accentSoft : hovered || pressed ? colors.surfaceSoft : colors.surface, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 })}>{on ? <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>✓</Text> : <Icon name={icon} size={15} color={colors.text} />}<Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{label}</Text></Pressable>;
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
  const openRecipe = (recipe: Recipe) => recipe.source === 'historical' ? draftDish({ name: archiveDishName(recipe) }) : router.push(`/home/recipe/${recipe.id}`);
  const aiListed = results.recipes.filter((recipe) => recipe.aiAssisted || recipe.source === 'generated').length;
  const cookRecipe = (recipe: Recipe) => { if (recipe.source === 'historical') { draftDish({ name: archiveDishName(recipe) }); return; } router.push(cookHref(recipe.id, undefined, recipe.servings)); };
  const searching = Boolean(query.trim());
  return <Page wide bare title={searching ? 'Search recipes' : 'Explore'}>
    {searching ? null : <View style={{ gap: 4, paddingTop: 12, paddingBottom: 4, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: split ? 44 : 32, lineHeight: split ? 52 : 40 }}>Explore</Text>
      <Text style={muted}>Recipes from around the world.</Text>
    </View>}
    <View style={{ minHeight: 56, borderRadius: 999, borderWidth: searchOn ? 1.5 : 1, paddingLeft: 18, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderColor: searchOn ? colors.accent : colors.line, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
      <Icon name="search" color={searchOn ? colors.accent : colors.textMuted} />
      <TextInput value={query} onFocus={()=>{setSuggestionFocus(true);setSearchOn(true);}} onBlur={()=>setSearchOn(false)} onChangeText={(value) => { setQuery(value); if (!(country || cuisine || time || diet || difficulty || meal || source || ingredients.trim())) setBrowse(false); setSuggestionFocus(true); setActiveSuggestion(-1); }} onKeyPress={event=>{const key=event.nativeEvent.key;if(key==='ArrowDown'||key==='ArrowUp'){event.preventDefault();setActiveSuggestion(old=>suggestKeys(key,old,dishSuggest.rows.length));}else if(key==='Escape'){setSuggestionFocus(false);} }} onSubmitEditing={() => {const hit=showSuggestions&&activeSuggestion>=0?dishSuggest.rows[activeSuggestion]:null;if(hit){setSuggestionFocus(false);router.push(hitHref(hit) as never);}else write({ q: query });}} accessibilityRole="combobox" aria-autocomplete="list" aria-expanded={showSuggestions}  returnKeyType="search" autoCorrect={false} maxLength={120} accessibilityLabel="Search dishes, ingredients, cuisines, or countries" placeholder="Search dishes or ingredients" placeholderTextColor={colors.textMuted} style={{ flex: 1, minWidth: 0, minHeight: 54, color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 16, outlineStyle: 'none' } as object} />
      {query.trim() ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => write({ q: '', mode: (country || cuisine || time || diet || difficulty || meal || source || ingredients.trim()) ? 'all' : '' })} style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" color={colors.textMuted} /></Pressable> : <View style={{ width: 12 }} />}
    </View>
    {showSuggestions?<DishDropdown query={query} data={dishSuggest.data} rows={dishSuggest.rows} loading={dishSuggest.loading} error={dishSuggest.error} active={activeSuggestion} onFill={(name)=>{setQuery(name);setActiveSuggestion(-1);setSuggestionFocus(true);}} onClose={()=>setSuggestionFocus(false)} onSearchRecipes={(q)=>write({ q })}/>:null}
    {(pickedIngredients.length||(suggestionFocus&&ingredientSuggestions.length))?<View style={{width:'100%',maxWidth:720,alignSelf:'center',gap:8}}><Text style={muted}>Check the ingredients you want in the recipe.</Text>{[...pickedIngredients.map((label)=>({id:`picked:${label.toLowerCase()}`,label})),...(suggestionFocus?ingredientSuggestions:[]).filter((item)=>!ingredientOn(item.label)).map((item)=>({id:item.id,label:item.label}))].map((item)=><Pressable key={item.id} accessibilityRole="checkbox" aria-checked={ingredientOn(item.label)} accessibilityState={{checked:ingredientOn(item.label)}} accessibilityLabel={`${item.label}, ingredient`} onPress={()=>toggleIngredient(item.label)} style={{minHeight:48,borderRadius:14,borderWidth:1,borderColor:ingredientOn(item.label)?colors.accent:colors.line,backgroundColor:ingredientOn(item.label)?colors.accentSoft:colors.surface,paddingHorizontal:14,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{color:ingredientOn(item.label)?colors.accent:colors.textMuted,fontFamily:'Figtree_700Bold',width:18}}>{ingredientOn(item.label)?'✓':'○'}</Text><Text style={ink}>{item.label}</Text></Pressable>)}</View>:null}
    {/* Explore's start page has its own pantry section, so this link only shows with a search or filter. */}
    {active ? <View style={{ width: '100%', maxWidth: 720, alignSelf: 'center', alignItems: 'flex-start' }}>
      <ActionLink icon="basket" title="Cook with my pantry" tint={colors.accentSoft} iconColor={colors.accent} onPress={() => router.push('/home/ingredients-discovery')} chevron />
    </View> : null}
    {/* On phones the filters scroll in one row instead of wrapping into a block of chips. */}
    <ScrollView horizontal={width < 720} scrollEnabled={width < 720} showsHorizontalScrollIndicator={false} style={width < 720 ? { marginHorizontal: -20, flexGrow: 0 } : null} contentContainerStyle={{ flexDirection: 'row', flexWrap: width < 720 ? 'nowrap' : 'wrap', gap: 8, justifyContent: width < 720 ? 'flex-start' : 'center', alignItems: 'center', paddingHorizontal: width < 720 ? 20 : 0 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: filters }} onPress={() => setFilters(true)} style={[pill, { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.surface }]}><Icon name="filter" size={16} color={colors.text} /><Text style={ink}>Filters</Text></Pressable>
      {quick('Breakfast', 'sun', meal === 'breakfast', () => write({ meal: meal === 'breakfast' ? '' : 'breakfast' }))}
      {quick('Lunch', 'sun', meal === 'lunch', () => write({ meal: meal === 'lunch' ? '' : 'lunch' }))}
      {quick('Dinner', 'moon', meal === 'dinner', () => write({ meal: meal === 'dinner' ? '' : 'dinner' }))}
      {quick('30 min or less', 'clock', time === 30, () => write({ time: time === 30 ? '' : '30' }))}
      {quick('Vegetarian', 'leaf', dietKey === 'vegetarian', () => write({ diet: dietKey === 'vegetarian' ? '' : 'vegetarian' }))}
    </ScrollView>
    <View style={{ width: '100%', gap: 14 }}>
    <Modal visible={filters} transparent animationType="fade" onRequestClose={() => setFilters(false)}><View style={{ flex: 1, backgroundColor: 'rgba(15,25,20,0.45)', justifyContent: 'center', alignItems: 'center', padding: 20 }}><View accessibilityViewIsModal style={{ width: '100%', maxWidth: 620, maxHeight: '90%', backgroundColor: colors.surface, borderRadius: 24, overflow: 'hidden' }}><View style={{ padding: 20, borderBottomWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}><Text style={heading}>Refine your recipes</Text><Pressable accessibilityRole="button" accessibilityLabel="Close filters" onPress={() => setFilters(false)} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" color={colors.text} /></Pressable></View><ScrollView contentContainerStyle={{ padding: 24 }}><View style={{ gap: 18 }}>
      <Text style={ink}>Country or tradition</Text>
      <Pressable accessibilityRole="button" onPress={openDirectory} style={field}><Text style={ink}>{countryLabel || 'All countries'} ▾</Text></Pressable>
      <TextInput accessibilityLabel="Filter country, cuisine, region, or tradition" value={cuisineQuery} onChangeText={setCuisineQuery} onSubmitEditing={() => cuisineQuery.trim() && applyClassification(cuisineQuery)} placeholder="Search countries and traditions" placeholderTextColor={colors.textMuted} style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.text }} />
      {cuisineQuery.trim() && !ambiguousCongo ? <Pressable accessibilityRole="button" onPress={() => applyClassification(cuisineQuery)} style={pill}><Text style={{ ...ink, color: colors.accent }}>Apply “{cuisineQuery.trim()}” →</Text></Pressable> : null}
      {ambiguousCongo ? <View style={{ gap: 8 }}><Text style={ink}>Which country?</Text>{['Republic of the Congo', 'Democratic Republic of the Congo'].map(name => <Pressable key={name} accessibilityRole="button" onPress={() => applyClassification(name)} style={pill}><Text style={{ ...ink, color: colors.accent }}>{name}</Text></Pressable>)}</View> : null}
      {matches.filter(name => name.toLowerCase() !== 'congo').map((name) => <Pressable key={name} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => applyClassification(name)}><Text style={{ ...ink, color: colors.accent }}>{name}</Text></Pressable>)}
      <Text style={ink}>Meal</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{['', 'breakfast', 'lunch', 'dinner'].map(value => <Choice key={value} label={value ? value[0].toUpperCase() + value.slice(1) : 'Any'} selected={meal === value} onPress={() => write({ meal: value })} />)}</View>
      <Text style={ink}>Cooking time</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[0, 15, 30, 60].map(value => <Choice key={value} label={value ? `${value} min or less` : 'Any time'} selected={time === value} onPress={() => write({ time: String(value || '') })} />)}</View>
      <Text style={ink}>Recipe source</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}><Choice label="All recipes" selected={!source} onPress={() => write({ source: '' })} /><Choice label="Community" selected={source === 'community'} onPress={() => write({ source: 'community' })} /><Choice label="AI-generated" selected={source === 'generated'} onPress={() => write({ source: 'generated' })} /><Choice label="Chefs" selected={source === 'chef'} onPress={() => write({ source: 'chef' })} /><Choice label="Cuisine" selected={source === 'catalog'} onPress={() => write({ source: 'catalog' })} /></View>
      <Text style={muted}>All recipes is the default. A cook is not a verified chef until credentials are reviewed. Kitchen-tested is a cooking record, not a recipe source.</Text>
      <Text style={ink}>Sort by</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{[{ value: 'relevance', label: query.trim() ? 'Best match' : 'Browse order' }, { value: 'fastest', label: 'Fastest' }, { value: 'alphabetical', label: 'A–Z' }].map((item) => <Choice key={item.value} label={item.label} selected={sort === item.value} onPress={() => write({ sort: item.value })} />)}</View>
      <Text style={ink}>Ingredients to include</Text>
      <Pressable accessibilityRole="button" onPress={()=>{setFilters(false);router.push('/home/ingredients-discovery');}}><Text style={{...muted,color:colors.accent}}>Have ingredients already? Cook with ingredients →</Text></Pressable>
      <TextInput accessibilityLabel="Find an ingredient" value={ingredientFind} onChangeText={setIngredientFind} maxLength={80} placeholder="Type an ingredient, then check it" placeholderTextColor={colors.textMuted} style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.text }} />
      {pickedIngredients.map((label)=><Pressable key={`filter-${label}`} accessibilityRole="checkbox" aria-checked={true} accessibilityState={{checked:true}} onPress={()=>toggleIngredient(label)} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{color:colors.accent,fontFamily:'Figtree_700Bold',width:18}}>✓</Text><Text style={ink}>{label}</Text></Pressable>)}
      {searchSuggestions(ingredientFind,data?.recipes||[],8).filter((item)=>item.kind==='ingredient'&&!ingredientOn(item.label)).map((item)=><Pressable key={item.id} accessibilityRole="checkbox" aria-checked={false} accessibilityState={{checked:false}} onPress={()=>toggleIngredient(item.label)} style={{minHeight:44,flexDirection:'row',alignItems:'center',gap:10}}><Text style={{color:colors.textMuted,fontFamily:'Figtree_700Bold',width:18}}>○</Text><Text style={ink}>{item.label}</Text></Pressable>)}
      <Text style={muted}>A checked ingredient must be listed in the recipe.</Text>
      <Text style={ink}>Dietary preference</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{['', 'vegetarian', 'vegan', 'gluten-free'].map((value) => <Choice key={value} label={value ? dietTitle(value) : 'Any diet'} selected={dietKey === value} onPress={() => write({ diet: value })} />)}</View>
      <Text style={ink}>Skill level</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{['', 'Easy', 'Medium', 'Hard'].map((value) => <Choice key={value} label={value || 'Any level'} selected={difficulty === value} onPress={() => write({ difficulty: value })} />)}</View>
      <Text style={muted}>Filters combine. Vegetarian, vegan, and gluten-free follow the written ingredients. Stock that does not say it is vegetable is left out of vegetarian. A diet label is not enough. This is not a certification.</Text>
      <Pressable accessibilityRole="button" onPress={() => write({ country: '', cuisine: '', time: '', meal: '', diet: '', difficulty: '', source: '', ingredients: '' })} style={pill}><Text style={ink}>Clear filters</Text></Pressable>
    </View></ScrollView><View style={{ padding: 20, borderTopWidth: 1, borderColor: colors.line }}><Pressable accessibilityRole="button" disabled={ambiguousCongo} accessibilityState={{disabled:ambiguousCongo}} onPress={() => { if (cuisineQuery.trim()) applyClassification(cuisineQuery); setFilters(false); setBrowse(true); }} style={{ minHeight: 50, borderRadius: 14, backgroundColor: ambiguousCongo ? colors.textMuted : colors.accent, alignItems: 'center', justifyContent: 'center' }}><Text style={{ ...ink, color: colors.surface }}>Show recipes →</Text></Pressable></View></View></View></Modal>
    {understood.q !== query.trim() && query.trim() ? <Text style={muted}>Searching for {understood.q || 'recipes'}{Number(understood.time) > 0 ? ` · ${understood.time} min or less total` : ''}</Text> : null}
    {/* With nothing typed or filtered, Explore starts from the cook's pantry and every dish by cuisine. */}
    {!active ? <ExploreKitchen /> : <Status loading={pending} loadingLabel={query.trim() ? 'Searching recipes…' : undefined} error={error ? "Couldn't load recipes. Check your connection and try again." : source === 'community' && data?.communityUnavailable ? "Couldn't load community recipes. Please try again." : ''} onRetry={reload}>
      {data?.communityUnavailable ? <Text style={muted}>Community recipes couldn't be loaded. <Text onPress={reload} style={{ color: colors.accent }}>Try again</Text></Text> : null}
      {chips.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{chips.map((item) => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={`Remove ${item.label}`} onPress={item.clear} style={{ minHeight: 36, borderRadius: 999, backgroundColor: colors.warningSoft, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={{ color: colors.warning, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{item.label}</Text><Text style={{ color: colors.warning, fontFamily: 'Figtree_600SemiBold' }}>×</Text></Pressable>)}</View> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}><Text accessibilityRole="header" style={{ ...heading, flex: 1 }}>{resultTitle}</Text></View>
      {leftOut.length ? <Pressable accessibilityRole="link" onPress={() => router.push('/profile/life')} style={{ gap: 4, padding: 12, borderRadius: 14, backgroundColor: colors.warningSoft }}><Text style={{ ...ink, color: colors.warning }}>Left out for your household · {leftOut.length}</Text><Text style={muted}>{leftOut.slice(0, 3).map((item) => `${item.title}: ${item.reason}`).join(' ')}{leftOut.length > 3 ? ` +${leftOut.length - 3} more.` : ''} Only written ingredient names are checked; this is not an allergy-safe label.</Text></Pressable> : null}
      {data?.corrected ? <Text style={muted}>Showing results for <Text style={ink}>{data.corrected}</Text>. <Text accessibilityRole="link" onPress={() => write({ q: `"${data.asked || query}"` })} style={{ ...ink, color: colors.accent }}>Search for “{data.asked || query}” instead</Text></Text> : null}
      {data?.writtenCatalog ? <Text style={muted}>Showing the Cuisine recipes saved in the app. The wider catalog could not be reached.</Text> : null}
      {!previewing ? <Text style={muted}>{generated.ready ? `A recipe option is available below. Check its source and review status before cooking.` : generatedShown ? `No published Cuisine recipe matches ${quoted || 'this search'}. A recipe is being written for this search.` : `${namedCount !== null && namedCount < publishedCount ? `${namedCount} ${namedCount === 1 ? 'recipe is' : 'recipes are'} named ${quoted}, listed first. ${publishedCount - namedCount} more ${publishedCount - namedCount === 1 ? 'only mentions it in its' : 'only mention it in their'} ingredients or description` : `${publishedCount} ${publishedCount === 1 ? 'recipe matches' : 'recipes match'}${[quoted, filterLabel].filter(Boolean).join(' · ') ? ` ${[quoted, filterLabel].filter(Boolean).join(' · ')}` : ''}`}.${aiListed ? ` ${aiListed === results.recipes.length && !results.hasMore ? (aiListed === 1 ? 'It is' : 'They are') : `${aiListed} on this page ${aiListed === 1 ? 'is' : 'are'}`} AI-generated and unverified.` : ''}${unwritten.length - bookNames ? ` ${unwritten.length - bookNames} documented ${unwritten.length - bookNames === 1 ? 'dish has' : 'dishes have'} no written recipe yet.` : ''}${bookNames ? ` ${bookNames} ${bookNames === 1 ? 'name comes' : 'names come'} from public-domain books. ${bookNames === 1 ? 'It is a name' : 'They are names'}, not a tested recipe.` : ''}${unrecorded.length ? ` ${unrecorded.length} more ${unrecorded.length === 1 ? 'dish is' : 'dishes are'} in this country and ${unrecorded.length === 1 ? 'is' : 'are'} not marked as ${meal || 'this meal'}.` : ''}`}</Text> : null}
      {writingDish ? <Text accessibilityLiveRegion="polite" style={muted}>Writing {writingDish}. The recipe is labeled AI-generated and is not a tested kitchen method.</Text> : null}
      {browse && query.trim() && (!source || source === 'generated') ? <GeneratedDish query={askedDish} enabled={willWrite} onState={onGenerated} /> : null}
      {saveError ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error, fontFamily: 'Figtree_400Regular' }}>{saveError}</Text> : null}
      {!showSuggestions && previewing && (results.completions || []).length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{results.completions.map((name) => <Pressable key={name} accessibilityRole="button" accessibilityLabel={`Search ${name}`} onPress={() => setQuery(name)} style={pill}><Text style={{ ...ink, color: colors.accent }}>{name}</Text></Pressable>)}</View> : null}
      {results.recipes.length ? previewing ? <View style={{ gap: 8 }}>{results.recipes.map((recipe) => <ResultRow key={recipe.id} title={recipe.title} lines={[[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · '), recipeSourceLine(recipe)]} accent={rowNote(recipe)} action={recipe.source === 'historical' ? 'Draft' : 'Open'} onPress={() => openRecipe(recipe)} />)}<Pressable accessibilityRole="button" onPress={() => setBrowse(true)} style={pill}><Text style={{ ...ink, color: colors.accent }}>See all results →</Text></Pressable></View> : <RecipeGrid recipes={results.recipes} base="/home/recipe" pageKey={pageKey} noteFor={rowNote} columns={split ? 3 : width >= 720 ? 2 : 1} savedIds={savedIds} onSave={toggleSave} onCook={cookRecipe} /> : null}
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
      {unwritten.length ? <View style={{ gap: 8 }}><Text style={ink}>Known dishes</Text><Text style={muted}>These dishes match this search. Opening a name uses Cuisine’s recipe API. A written catalog recipe opens as itself. A name with no recipe is written and labeled AI-generated.</Text>{unwritten.slice(0, dishLimit).map((dish) => <DishRow key={`${dish.source || 'dish'}-${dish.name}`} dish={dish} onPress={() => draftDish(dish)} note={dish.source === 'historical' ? 'Public-domain dish name. Open it and Cuisine writes a recipe.' : dish.source === 'wikidata' ? 'Wikidata · CC0 · no written recipe yet' : 'No written recipe yet · opens through the recipe API'} />)}{unwritten.length > dishLimit ? <Pressable accessibilityRole="button" onPress={() => setDishLimit((value) => value + 120)} style={pill}><Text style={ink}>Show more dishes · {unwritten.length - dishLimit} remaining</Text></Pressable> : null}</View> : null}
      {unrecorded.length ? <View style={{ gap: 8 }}><Text style={ink}>Meal not recorded</Text><Text style={muted}>These dishes belong to this search. Cuisine has not marked them as {meal || 'this meal'}, so they are not counted as {meal || 'that meal'}.</Text>{unrecorded.slice(0, dishLimit).map((dish) => <DishRow key={dish.name} dish={dish} onPress={() => draftDish(dish)} note={dish.source === 'wikidata' ? 'Wikidata · CC0 · meal not recorded' : 'Meal not recorded · opens through the recipe API'} />)}{unrecorded.length > dishLimit ? <Pressable accessibilityRole="button" onPress={() => setDishLimit((value) => value + 48)} style={pill}><Text style={ink}>Show more dishes · {unrecorded.length - dishLimit} remaining</Text></Pressable> : null}</View> : null}
      {!results.recipes.length && !(results.excluded || []).length && !generatedShown ? <View style={{ gap: 14, padding: 22, borderRadius: 22, backgroundColor: colors.surfaceSoft }}>
        <Text style={heading}>{source === 'chef' ? 'No verified chef recipes' : source === 'generated' ? 'No AI-generated recipes' : source === 'community' ? 'No matching community recipes' : query.trim() ? 'No published recipe for this search' : 'No published recipe matches these filters'}</Text><Text style={muted}>{source === 'chef' ? 'Cuisine shows Verified chef only after a credential review. No cook is marked that way for this search.' : source === 'community' ? 'Your meal and country choices are still here. Include the wider recipe collection without losing them.' : active ? `No published recipe matches ${[query.trim() ? `“${query.trim()}”` : '', ingredients.trim() ? `ingredients: ${ingredients}` : '', country ? countryLabel : '', cuisine, time ? `${time} minutes or less` : '', diet, difficulty, meal, sourceName].filter(Boolean).join(' · ')}.` : 'Published recipes will appear here as cooks add them.'}</Text>
        {source === 'community' ? <Pressable accessibilityRole="button" onPress={() => write({ source: '' })} style={pill}><Text style={ink}>Include all recipe sources</Text></Pressable> : null}
        {source === 'catalog' ? <Pressable accessibilityRole="button" onPress={() => write({ source: '' })} style={pill}><Text style={ink}>Include community recipes too</Text></Pressable> : null}
        {(country || cuisine || time || diet || difficulty || meal || source || ingredients) ? <Pressable accessibilityRole="button" onPress={() => { resetFilters(); write({ country: '', cuisine: '', time: '', meal: '', diet: '', difficulty: '', source: '', ingredients: '', mode: query.trim() ? 'all' : '' }); }} style={pill}><Text style={ink}>Remove filters, keep my search</Text></Pressable> : null}
        {query.trim() && (country || cuisine || time || diet || difficulty || meal || source || ingredients) ? <Pressable accessibilityRole="button" onPress={() => write({ q: '' })} style={pill}><Text style={ink}>Clear search, keep filters</Text></Pressable> : null}
        {(results.excluded || []).length ? null : results.suggestions.map((name) => <Pressable key={name} accessibilityRole="button" onPress={() => setQuery(name)} style={pill}><Text style={{ ...ink, color: colors.accent }}>Try {name}</Text></Pressable>)}
        {!results.recipes.length && !(results.excluded || []).length && (meal || time || country || cuisine) ? <Pressable accessibilityRole="button" onPress={() => draftDish({ name: ['A', meal || 'meal', quoted ? `matching ${quoted}` : '', country ? `from ${countryLabel}` : '', time ? `ready in ${time} minutes` : ''].filter(Boolean).join(' ') })} style={pill}><Text style={{ ...ink, color: colors.accent }}>Write a recipe for these filters</Text></Pressable> : null}
        {(results.related || []).length ? <Section title="Published recipes that share a word" note="These are not the dish you typed. They are recipes already in Cuisine." items={results.related} resetKey={pageKey} render={(recipe: Recipe) => <ResultRow key={recipe.id} title={recipe.title} lines={[[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · '), recipe.source === 'historical' ? 'Dish name. Open it and Cuisine writes a recipe.' : recipeSourceLine(recipe)]} action={recipe.source === 'historical' ? 'Draft' : 'Open'} onPress={() => openRecipe(recipe)} />} /> : null}
        {query.trim().length>=3&&!results.country?<View style={{gap:10}}>
          {relatedSearchNames(query).map(name=><Pressable key={name} accessibilityRole="button" onPress={()=>{setQuery(name);setBrowse(true);setSuggestionFocus(false);}} style={pill}><Text style={ink}>Search {name}</Text></Pressable>)}
          <Pressable accessibilityRole="link" onPress={()=>{setFallbackError('');Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(query.trim()+' recipe')}`).catch(()=>setFallbackError('Could not open the web search. Please try again.'));}} style={pill}><Text style={ink}>Search the web for this recipe ↗</Text></Pressable>
          <Text style={{...muted,fontSize:13}}>Opens external websites. Cuisine has not verified or imported those results.</Text>{fallbackError?<Text accessibilityLiveRegion="polite" style={muted}>{fallbackError}</Text>:null}
        </View>:null}
        <Pressable accessibilityRole="button" onPress={() => write({ q: '', country: '', cuisine: '', time: '', meal: '', diet: '', difficulty: '', source: '', ingredients: '', sort: 'relevance' })} style={pill}><Text style={ink}>Clear all and browse recipes</Text></Pressable>
      </View> : null}
      {!previewing && (results.hasMore || index > 0) ? <ResultPager label="recipe results" page={{ index, pages: results.hasMore ? index + 2 : index + 1, previous: () => setPosition({ key: pageKey, index: Math.max(0, index - 1) }), next: () => { if (data?.nextCursor) cursors.current.set(`${pageKey}:${index + 1}`, data.nextCursor); setPosition({ key: pageKey, index: index + 1 }); } }} /> : null}
      {!idle && query.trim() ? <Pressable accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }} onPress={() => router.push({ pathname: '/challenges/feed', params: { lane: 'following', chef: query.trim() } })}><Text style={{ ...ink, color: colors.accent }}>Find cooks in Community →</Text></Pressable> : null}
    </Status>}
    {active && !pending && !error && !results.recipes.length && !generatedShown ? <Pressable accessibilityRole="button" onPress={() => write({q:'',country:'',cuisine:'',time:'',diet:'',difficulty:'',meal:'',source:'',ingredients:''})} style={{minHeight:44,justifyContent:'center'}}><Text style={{...ink,color:colors.accent}}>Browse the catalog without these filters →</Text></Pressable> : null}
    </View>
  </Page>;
}

function DishRow({ dish, onPress, note }: { dish: { name: string; image?: string; imageCredit?: string; imageLabel?: string; countries?: string[] }; onPress: () => void; note: string }) {
  return <ResultRow title={dish.name} lines={[(dish.countries || []).join(' · '), note, dish.imageCredit || '']} image={dish.image} imageLabel={dish.imageLabel || `${dish.name}. Wikimedia Commons photograph.`} action="Draft" onPress={onPress} />;
}

// One look for every result list, so a recipe, a dish name and a related recipe read the same way.
// Nothing is clipped: titles and details wrap to as many lines as they need.
function ResultRow({ title, lines, accent, image, imageLabel, action = 'Open', onPress }: { title: string; lines: string[]; accent?: string; image?: string; imageLabel?: string; action?: 'Open' | 'Draft'; onPress: () => void }) {
  const { colors, scheme } = useTheme();
  const reduce = useReduceMotion();
  const [hot, setHot] = useState(false);
  const lifted = hot && !reduce;
  const shown = lines.filter(Boolean);
  const drafts = action === 'Draft';
  return <Pressable accessibilityRole="button" accessibilityLabel={`${drafts ? 'Draft' : 'Open'} ${title}. ${[...shown, accent].filter(Boolean).join('. ')}`} onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => ({ minHeight: 72, padding: 12, gap: 12, borderRadius: 18, backgroundColor: pressed ? colors.surfaceSoft : colors.surface, borderWidth: 1, borderColor: hot ? colors.accent : colors.line, flexDirection: 'row', alignItems: 'center', transform: [{ translateY: lifted ? -2 : 0 }, { scale: pressed && !reduce ? 0.99 : 1 }], shadowColor: '#2A1630', shadowOpacity: scheme === 'dark' ? 0 : lifted ? 0.1 : 0.03, shadowRadius: lifted ? 16 : 8, shadowOffset: { width: 0, height: lifted ? 8 : 3 }, ...(reduce ? {} : { transitionProperty: 'transform, box-shadow, border-color, background-color', transitionDuration: '180ms' }) } as object)}>
    {image ? <Image accessibilityLabel={imageLabel || title} source={{ uri: image }} style={{ width: 84, height: 64, borderRadius: 12, backgroundColor: colors.surfaceSoft }} /> : <View style={{ width: 64, height: 64, borderRadius: 14, backgroundColor: hot ? colors.accentFill : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name={drafts ? 'sparkle' : 'book'} size={22} color={hot ? colors.onAccent : colors.accent} /></View>}
    <View style={{ flex: 1, gap: 3 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 17, lineHeight: 22 }}>{title}</Text>
      {shown.map((text, index) => <Text key={`${index}:${text}`} style={{ color: colors.textMuted, fontFamily: index ? 'Figtree_400Regular' : 'Figtree_500Medium', fontSize: index ? 12 : 13, lineHeight: index ? 16 : 18 }}>{text}</Text>)}
      {accent ? <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 13, lineHeight: 18 }}>{accent}</Text> : null}
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, minHeight: 34, backgroundColor: hot ? colors.accentFill : colors.accentSoft }}>
      <Icon name={drafts ? 'sparkle' : 'chev'} size={14} color={hot ? colors.onAccent : colors.accent} />
      <Text style={{ color: hot ? colors.onAccent : colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>{action}</Text>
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
    <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, backgroundColor: pressed ? colors.surface : tint, transform: [{ translateY: hot && !reduce ? -1 : 0 }], shadowColor: '#2A1630', shadowOpacity: hot && !reduce ? 0.08 : 0, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } })}>
      <Icon name={icon} size={16} color={iconColor} />
      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{title}</Text>
      {chevron ? <View style={{ transform: [{ translateX: hot && !reduce ? 3 : 0 }] }}><Icon name="chev" size={16} color={colors.textMuted} /></View> : null}
    </Pressable>
  );
}
