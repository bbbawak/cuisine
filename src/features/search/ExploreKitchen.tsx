import { useRouter } from 'expo-router';
import { useWindowDimensions } from '@/kit/appWindow';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { type Recipe } from '@/lib/chefApi';
import { loadPublishedCatalog } from '@/lib/catalog';
import { DishPhoto, useLoad } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { readinessOf } from '@/kit/ReadinessBadge';
import { useTheme } from '@/theme/ThemeProvider';
import { cardTime } from '@/lib/time';
import { mealExperience } from '../../../shared/recipe-quality';
import { rankPantryRecipes } from '../../../shared/pantry-match';
import { classifications } from '../../../shared/catalog-model';
import { usePantryInventory } from './usePantryInventory';

// Cooking styles grouped from each recipe's own tags and title words. A grouping for browsing, not a claim.
const STYLES: { label: string; words: string[]; meal?: string }[] = [
  { label: 'Soups and stews', words: ['soup', 'stew', 'eru', 'egusi', 'curry'] },
  { label: 'Rice', words: ['rice', 'jollof', 'congee', 'waakye'] },
  { label: 'Beans and lentils', words: ['beans', 'bean', 'lentils', 'lentil', 'chickpeas', 'chickpea', 'fava', 'ful'] },
  { label: 'Grilled', words: ['grill', 'grilled', 'skewers', 'suya'] },
  { label: 'Fried', words: ['fried', 'fry', 'akara', 'puffpuff', 'plantain'] },
  { label: 'Pasta and noodles', words: ['pasta', 'noodles', 'spaghetti'] },
  { label: 'Salads and no-cook', words: ['salad', 'no-cook'] },
  { label: 'Breakfast', words: ['porridge', 'oats', 'omelette', 'eggs', 'yogurt'], meal: 'breakfast' },
  { label: 'Lunch', words: [], meal: 'lunch' },
  { label: 'Dinner', words: [], meal: 'dinner' },
  { label: 'Quick (30 min or less)', words: [] },
];
const inStyle = (recipe: Recipe, label: string) => {
  const style = STYLES.find((item) => item.label === label);
  if (!style) return true;
  if (style.meal && (recipe.meals || []).some((meal) => meal === style.meal)) return true;
  if (!style.words.length) return style.meal ? false : Number(recipe.minutes) > 0 && Number(recipe.minutes) <= 30;
  const words = new Set([...(recipe.tags || []), ...String(recipe.title).toLowerCase().split(/[^a-z-]+/)].map((word) => String(word).toLowerCase()));
  return style.words.some((word) => words.has(word));
};
const cuisineOf = (recipe: Recipe) => classifications(recipe).cuisines[0] || recipe.cuisine || 'Other';
const regionOf = (recipe: Recipe) => classifications(recipe).regions[0] || 'Other';

export function ExploreKitchen() {
  const { colors } = useTheme();
  const load = useCallback(() => loadPublishedCatalog(), []);
  const { data, error, reload } = useLoad(load);
  const recipes = useMemo(() => (data?.recipes || []).filter((recipe) => recipe.id && recipe.ingredients?.length && recipe.source !== 'historical'), [data]);
  if (error) return <View style={{ gap: 12, width: '100%', maxWidth: 720, alignSelf: 'center' }}>
    <Text style={{ color: colors.error, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24 }}>Couldn't load recipes. Check your connection and try again.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Try again" onPress={reload} style={{ minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Try again</Text></Pressable>
  </View>;
  return <View style={{ gap: 32, width: '100%', maxWidth: 1080, alignSelf: 'center' }}>
    <CountryCircles recipes={recipes} />
    <SeasonBanner recipes={recipes} />
    <PlateGrid recipes={recipes} />
    <PantryMatches recipes={recipes} />
    <CuisineBrowser recipes={recipes} />
  </View>;
}

const PLACES = [
  { name: 'Cameroon', query: 'Cameroon', cover: 'mbongotchobi' },
  { name: 'Italy', query: 'Italy', cover: 'aglio' },
  { name: 'Japan', query: 'Japan', cover: 'miso' },
  { name: 'Mexico', query: 'Mexico', cover: 'tacos' },
  { name: 'India', query: 'India', cover: 'chana' },
  { name: 'Nigeria', query: 'Nigeria', cover: 'jollof' },
];

const PLATES = ['jollof', 'padthai', 'suya', 'tagine', 'shakshuka', 'griot', 'chana', 'tacos', 'moambe', 'akara', 'aglio', 'mbongotchobi'];

function showsPhoto(recipe: Recipe) {
  const image = String(recipe.image || '');
  return image.startsWith('/') && (recipe.imageSource === 'generated' || !recipe.imageLevel || recipe.imageLevel <= 2);
}

function CountryCircles({ recipes }: { recipes: Recipe[] }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= 800;
  const cards = PLACES.map((place) => {
    const cover = recipes.find((recipe) => recipe.id === place.cover && showsPhoto(recipe));
    return <Pressable key={place.name} accessibilityRole="link" accessibilityLabel={`${place.name}. Explore dishes`} onPress={() => router.push(`/home/dishes?q=${encodeURIComponent(place.query)}` as never)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ width: wide ? undefined : 220, flex: wide ? 1 : undefined, minWidth: 0, borderRadius: 18, overflow: 'hidden', borderWidth: 0, backgroundColor: 'transparent', opacity: pressed ? 0.92 : 1, transform: hovered && !pressed ? [{ translateY: -2 }] : [] })}>
      <View style={{ aspectRatio: 1, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.surfaceSoft }}>
        {cover ? <DishPhoto recipe={cover} style={{ width: '100%', aspectRatio: 1 }} /> : null}
      </View>
      <View style={{ padding: 12 }}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{place.name}</Text>
      </View>
    </Pressable>;
  });
  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22 }}>Explore by country</Text>
      <Pressable accessibilityRole="link" accessibilityLabel="View all countries" onPress={() => router.push('/home/atlas')} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>View all</Text></Pressable>
    </View>
    {wide ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>{cards}</View> : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>{cards}</ScrollView>}
  </View>;
}

function SeasonBanner({ recipes }: { recipes: Recipe[] }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const cover = recipes.find((recipe) => recipe.id === 'hol-roast-turkey' && showsPhoto(recipe)) || recipes.find((recipe) => recipe.id === 'hol-pumpkin-pie' && showsPhoto(recipe));
  return <Pressable accessibilityRole="link" accessibilityLabel="Seasons and celebrations. Explore occasions" onPress={() => router.push('/home/occasions?collection=thanksgiving' as never)} style={({ pressed }) => ({ borderRadius: 24, overflow: 'hidden', borderWidth: 0, backgroundColor: colors.accentSoft, opacity: pressed ? 0.94 : 1 })}>
    <View style={{ flexDirection: width >= 720 ? 'row' : 'column' }}>
      {cover ? <DishPhoto recipe={cover} style={{ width: width >= 720 ? 280 : '100%', aspectRatio: 4 / 3 }} /> : null}
      <View style={{ flex: 1, padding: 20, gap: 8, justifyContent: 'center' }}>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>November 26</Text>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 26, lineHeight: 32 }}>The Thanksgiving table</Text>
        <Text style={{ color: colors.textMuted, fontSize: 15, lineHeight: 22 }}>Turkey, stuffing, the sides, and pies. A written menu, not every family table.</Text>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>Open the menu →</Text>
      </View>
    </View>
  </Pressable>;
}

function PlateGrid({ recipes }: { recipes: Recipe[] }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const picks = PLATES.map((id) => recipes.find((recipe) => recipe.id === id)).filter((recipe): recipe is Recipe => Boolean(recipe && showsPhoto(recipe)));
  if (!picks.length) return null;
  const columns = width >= 900 ? 3 : 2;
  return <View style={{ gap: 12 }}>
    <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22 }}>Plates in the collection</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {picks.map((recipe) => <Pressable key={recipe.id} accessibilityRole="link" accessibilityLabel={`${recipe.title}, ${recipe.cuisine || 'recipe'}`} onPress={() => router.push(`/home/recipe/${recipe.id}` as never)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ width: columns === 2 ? '47%' : '31%', flexGrow: 0, flexBasis: columns === 2 ? '47%' : '31%', borderRadius: 20, overflow: 'hidden', borderWidth: 0, backgroundColor: 'transparent', opacity: pressed ? 0.94 : 1, transform: hovered && !pressed ? [{ translateY: -2 }] : [] })}>
        <View style={{ aspectRatio: 1, borderRadius: 18, overflow: 'hidden' }}><DishPhoto recipe={recipe} style={{ width: '100%', aspectRatio: 1 }} /></View>
        <View style={{ padding: 12, gap: 4 }}>
          <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{recipe.title}</Text>
          <Text numberOfLines={1} style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ')}</Text>
        </View>
      </Pressable>)}
    </View>
  </View>;
}

// Everything in the catalog ranked against what the cook saved in their fridge, kitchen and pantry.
function PantryMatches({ recipes }: { recipes: Recipe[] }) {
  const { colors } = useTheme();
  const router = useRouter();
  const inventory = usePantryInventory();
  const stock = inventory.data?.stock || [];
  const ranked = useMemo(() => stock.length ? rankPantryRecipes(recipes, stock, { assumeStaples: inventory.data?.preferences.assumeStaples }) : [], [recipes, stock, inventory.data]);
  const ready = ranked.filter((item) => item.readiness.ready);
  // Three honest groups: ready, foods there but an amount unconfirmed, and short of one or two foods.
  const check = ranked.filter((item) => readinessOf(item.readiness).state === 'check');
  const almost = ranked.filter((item) => readinessOf(item.readiness).state === 'missing' && item.readiness.missing.length + item.readiness.unknown.length <= 2);
  if (inventory.loading) return null;
  const ideas = ['chana', 'tacos', 'chickpeasalad'].map((id) => recipes.find((recipe) => recipe.id === id)).filter((recipe): recipe is Recipe => Boolean(recipe && showsPhoto(recipe)));
  if (!stock.length) return <View style={{ gap: 14 }}>
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22 }}>Made for your kitchen</Text>
      <Pressable accessibilityRole="link" accessibilityLabel="Add your pantry" onPress={() => router.push('/profile/pantry')} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>Add pantry</Text></Pressable>
    </View>
    <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>These are written recipes. Pantry ready appears only after you save what you have.</Text>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {ideas.map((recipe) => <Pressable key={recipe.id} accessibilityRole="link" accessibilityLabel={recipe.title} onPress={() => router.push(`/home/recipe/${recipe.id}` as never)} style={({ pressed }) => ({ width: 200, flexGrow: 0, gap: 8, opacity: pressed ? 0.9 : 1 })}>
        <DishPhoto recipe={recipe} style={{ width: '100%', aspectRatio: 1, borderRadius: 18 }} />
        <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>{recipe.title}</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{[recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ')}</Text>
      </Pressable>)}
    </View>
  </View>;
  return <View style={{ gap: 16 }}>
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 28 }}>Made for your kitchen</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14 }}>{`${stock.length} ${stock.length === 1 ? 'item' : 'items'} in your pantry · ${ready.length} ready · ${check.length} to check · ${almost.length} missing one or two`}</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push('/profile/pantry')} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>Edit pantry</Text></Pressable>
    </View>
    {ready.length ? <Rail title="Ready with your pantry" items={ready.map(({ recipe, readiness }) => ({ recipe, note: readiness.label, good: true }))} /> : <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14 }}>Nothing is fully covered yet. The dishes below need only one or two things.</Text>}
    {check.length ? <Rail title="Check amounts" items={check.map(({ recipe, readiness }) => ({ recipe, note: readinessOf(readiness).label + (readinessOf(readiness).detail ? ` · ${readinessOf(readiness).detail}` : ''), good: false }))} /> : null}
    {almost.length ? <Rail title="Missing one or two" items={almost.map(({ recipe, readiness }) => ({ recipe, note: `Need ${[...readiness.missing, ...readiness.unknown].map((line: { name: string }) => line.name).slice(0, 2).join(', ')}`, good: false }))} /> : null}
  </View>;
}

function Rail({ title, items }: { title: string; items: { recipe: Recipe; note: string; good: boolean }[] }) {
  const { colors } = useTheme();
  const router = useRouter();
  return <View style={{ gap: 10 }}>
    <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 0, textTransform: 'none' }}>{title} · {items.length}</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 4 }}>
      {items.slice(0, 24).map(({ recipe, note, good }) => <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={`${recipe.title}. ${note}`} onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={({ pressed }) => ({ width: 168, gap: 6, opacity: pressed ? 0.85 : 1 })}>
        <DishPhoto recipe={recipe} style={{ width: 168, aspectRatio: 1, borderRadius: 16 }} />
        <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15, lineHeight: 20 }}>{recipe.title}</Text>
        <Text numberOfLines={1} style={{ color: good ? colors.success : colors.warning, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{note}</Text>
      </Pressable>)}
    </ScrollView>
  </View>;
}

// Two dropdowns: every cuisine (grouped by region) and every cooking style. Picking one lists its dishes with photos.
function CuisineBrowser({ recipes }: { recipes: Recipe[] }) {
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [cuisine, setCuisine] = useState('');
  const [style, setStyle] = useState('');
  const [open, setOpen] = useState<'' | 'cuisine' | 'style'>('');
  const [shownList, setShownList] = useState(false);
  const regions = useMemo(() => {
    const map = new Map<string, Map<string, number>>();
    for (const recipe of recipes) {
      const region = regionOf(recipe), name = cuisineOf(recipe);
      if (!map.has(region)) map.set(region, new Map());
      map.get(region)!.set(name, (map.get(region)!.get(name) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([region, names]) => ({ region, names: [...names.entries()].sort((a, b) => a[0].localeCompare(b[0])) }));
  }, [recipes]);
  const styles = useMemo(() => STYLES.map((item) => ({ label: item.label, count: recipes.filter((recipe) => inStyle(recipe, item.label)).length })).filter((item) => item.count), [recipes]);
  const shown = recipes.filter((recipe) => (!cuisine || cuisineOf(recipe) === cuisine) && (!style || inStyle(recipe, style)));
  const groups = useMemo(() => {
    const map = new Map<string, Recipe[]>();
    for (const recipe of shown) { const key = cuisineOf(recipe); map.set(key, [...(map.get(key) || []), recipe]); }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [shown]);
  const columns = width >= 1024 ? 4 : width >= 720 ? 3 : 2;
  const card = `${100 / columns - 2}%` as const;
  if (!recipes.length) return null;
  const select = (kind: 'cuisine' | 'style', label: string, value: string) => <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === kind }} onPress={() => setOpen(open === kind ? '' : kind)} style={{ flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, borderColor: open === kind ? colors.accent : colors.line, backgroundColor: colors.surface }}>
    <View style={{ flex: 1 }}>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 11 }}>{label}</Text>
      <Text numberOfLines={1} style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{value}</Text>
    </View>
    <View style={{ transform: [{ rotate: open === kind ? '-90deg' : '90deg' }] }}><Icon name="chev" size={16} color={colors.textMuted} /></View>
  </Pressable>;
  const option = (label: string, count: number, on: boolean, pick: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { pick(); setOpen(''); }} style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, borderRadius: 10, backgroundColor: on ? colors.accentSoft : pressed ? colors.surfaceSoft : 'transparent' })}>
    <Text style={{ color: on ? colors.accent : colors.text, fontFamily: on ? 'Figtree_700Bold' : 'Figtree_500Medium', fontSize: 15 }}>{label}</Text>
    <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{count}</Text>
  </Pressable>;
  return <View style={{ gap: 14 }}>
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22 }}>Recipes already written</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14 }}>{`${recipes.length} written recipes. Searching a dish that is not here can still open a labeled draft.`}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: shownList }} onPress={() => setShownList((value) => !value)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>{shownList ? 'Hide' : 'Show'}</Text></Pressable>
    </View>
    {shownList ? <View style={{ gap: 14 }}>
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {select('cuisine', 'Cuisine', cuisine || 'All cuisines')}
      {select('style', 'Style', style || 'All styles')}
    </View>
    {open === 'cuisine' ? <View style={{ borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 6, gap: 2 }}>
      {option('All cuisines', recipes.length, !cuisine, () => setCuisine(''))}
      {regions.map(({ region, names }) => <View key={region} style={{ gap: 2 }}>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_700Bold', fontSize: 11, letterSpacing: 0, textTransform: 'none', paddingHorizontal: 14, paddingTop: 10, paddingBottom: 4 }}>{region}</Text>
        {names.map(([name, count]) => option(name, count, cuisine === name, () => setCuisine(name)))}
      </View>)}
    </View> : null}
    {open === 'style' ? <View style={{ borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, padding: 6, gap: 2 }}>
      {option('All styles', recipes.length, !style, () => setStyle(''))}
      {styles.map((item) => option(item.label, item.count, style === item.label, () => setStyle(item.label)))}
    </View> : null}
    {!shown.length ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15 }}>No {style.toLowerCase()} dishes in {cuisine} yet.</Text> : null}
    {groups.map(([name, list]) => <View key={name} style={{ gap: 10 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 17 }}>{name} <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 14 }}>· {list.length}</Text></Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {list.map((recipe) => <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={recipe.title} onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={({ pressed }) => ({ width: card, flexGrow: 0, flexBasis: card, maxWidth: columns === 2 ? '48.5%' : 260, gap: 6, opacity: pressed ? 0.85 : 1 })}>
          <View style={{ aspectRatio: 1, borderRadius: 16, overflow: 'hidden' }}><DishPhoto recipe={recipe} style={{ width: '100%', aspectRatio: 1 }} /></View>
          <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15, lineHeight: 20 }}>{recipe.title}</Text>
          <Text numberOfLines={1} style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{[mealExperience(recipe).label, cardTime(recipe)].filter(Boolean).join(' · ')}</Text>
        </Pressable>)}
      </View>
    </View>)}
    </View> : null}
  </View>;
}
