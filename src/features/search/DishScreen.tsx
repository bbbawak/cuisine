import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Image, Pressable, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { ReadinessBadge } from '@/kit/ReadinessBadge';
import { Button } from '@/kit/Button';
import { useTheme } from '@/theme/ThemeProvider';
import { getApiUrl } from '@/utils/api';
import { cardTime } from '@/lib/time';
import { loadDish, hitHref, type DishPage } from '@/lib/dishSearch';
import { writePublicRecipe } from '@/lib/writeRecipe';
import { addPantryGroceries } from '@/lib/pantryGroceries';
import { pantryReadiness } from '../../../shared/pantry-match';
import { regionalPreparation } from '../../../shared/regional-preparations';
import { Linking } from 'react-native';
import { usePantryInventory } from './usePantryInventory';

type Sort = 'best' | 'fastest' | 'fewest' | 'easiest';
const SORTS: { id: Sort; label: string }[] = [{ id: 'best', label: 'Best match' }, { id: 'fastest', label: 'Fastest' }, { id: 'fewest', label: 'Fewest ingredients' }, { id: 'easiest', label: 'Easiest' }];
const LEVEL: Record<string, number> = { easy: 0, medium: 1, hard: 2 };
const photo = (image: string) => image.startsWith('/media/') ? `${getApiUrl()}${image}` : image;

// A canonical dish: where it is cooked, every published recipe for it, and an AI-assisted recipe when none exists.
export function DishScreen() {
  const { id, country: picked } = useLocalSearchParams<{ id: string; country?: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const wide = useWindowDimensions().width >= 900;
  // Keep the real reason when loading fails, so the page can say what happened instead of blaming the connection.
  const [why, setWhy] = useState('');
  const load = useCallback(() => loadDish(String(id)).catch((reason) => { setWhy(reason instanceof Error ? reason.message : ''); throw reason; }), [id]);
  const guessName = String(id || '').replace(/^wd-/, '').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const { data: dish, loading, error, reload } = useLoad<DishPage>(load);
  const inventory = usePantryInventory();
  const stock = inventory.data?.stock || [];
  const [country, setCountry] = useState(String(picked || ''));
  const [sort, setSort] = useState<Sort>('best');
  const [writing, setWriting] = useState(false);
  const [draftOpen, setDraftOpen] = useState(false);
  const [servings, setServings] = useState(4);
  const [protein, setProtein] = useState<'' | 'with' | 'without'>('');
  const [foods, setFoods] = useState('');
  const [limit, setLimit] = useState(0);
  const [note, setNote] = useState('');
  const [failed, setFailed] = useState(false);
  const region = dish?.regional.find((item) => item.code === country);
  const recipes = useMemo(() => {
    const list = (dish?.recipes || []).filter((recipe) => !region || region.recipeIds.includes(recipe.id)).map((recipe) => ({ recipe, review: stock.length ? pantryReadiness(recipe, stock, { assumeStaples: inventory.data?.preferences.assumeStaples }) : null }));
    const minutes = (recipe: { minutes?: number }) => Number(recipe.minutes) || Infinity;
    if (sort === 'fastest') list.sort((a, b) => minutes(a.recipe) - minutes(b.recipe));
    if (sort === 'fewest') list.sort((a, b) => (a.recipe.ingredients?.length || 0) - (b.recipe.ingredients?.length || 0));
    if (sort === 'easiest') list.sort((a, b) => (LEVEL[String(a.recipe.difficulty).toLowerCase()] ?? 3) - (LEVEL[String(b.recipe.difficulty).toLowerCase()] ?? 3));
    return list;
  }, [dish, region, sort, stock, inventory.data]);
  const write = async () => {
    if (!dish || writing) return;
    setWriting(true); setNote('');
    // Preserve the selected preparation through the generation request.
    try {
      const recipe = await writePublicRecipe(dish.name, { place: region?.name || '', servings, protein, ingredients: foods, minutes: limit });
      router.push(`/home/recipe/${recipe.id}`);
    }
    catch (reason) { setNote(reason instanceof Error ? reason.message : 'The recipe could not be written. Please try again.'); }
    finally { setWriting(false); }
  };
  const elsewhere = (dish?.recipes || []).filter((recipe) => !region || !region.recipeIds.includes(recipe.id));
  const coverage = dish ? `${dish.recipes.length} published ${dish.recipes.length === 1 ? 'recipe' : 'recipes'} across all countries${region ? (region.recipeIds.length ? ` · ${region.recipeIds.length} from ${region.name}` : ` · None from ${region.name} yet`) : ''}` : '';
  const chip = (label: string, on: boolean, onPress: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={{ minHeight: 40, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 999, borderWidth: 1, borderColor: on ? colors.accent : colors.line, backgroundColor: on ? colors.accentSoft : colors.surface }}>
    <Text style={{ color: on ? colors.accent : colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{on ? '✓ ' : ''}{label}</Text>
  </Pressable>;
  const muted = { color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 };
  if (error && !dish) return <Page wide title={/^Q\d+$/i.test(guessName) ? 'Dish' : guessName}>
    <View style={{ gap: 12, padding: 18, borderRadius: 18, backgroundColor: colors.surfaceSoft }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{/too long/i.test(why) ? 'The dish took too long to load.' : /not in the catalog/i.test(why) ? 'This dish is not in the catalog.' : 'The dish could not be loaded.'}</Text>
      <Text style={muted}>{why && !/too long/i.test(why) ? why : 'The server may be starting up. Trying again usually works.'} You can also search the recipes directly.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Button label="Try again" onPress={() => { setWhy(''); reload(); }} />
        <Button label={`Search recipes for ${/^Q\d+$/i.test(guessName) ? 'this dish' : guessName}`} variant="secondary" onPress={() => router.push(`/explore?q=${encodeURIComponent(/^Q\d+$/i.test(guessName) ? '' : guessName)}&mode=all`)} />
      </View>
    </View>
  </Page>;
  return <Page wide title={dish?.name || 'Dish'}>
    <Status loading={loading && !dish} error="" onRetry={reload}>
      {dish ? <View style={{ gap: 22 }}>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 18 }}>
          {dish.image && !failed ? <Image source={{ uri: photo(dish.image) }} onError={() => setFailed(true)} accessibilityLabel={dish.name} style={{ width: wide ? 360 : '100%', aspectRatio: 4 / 3, borderRadius: 20 }} />
            : <View style={{ width: wide ? 360 : '100%', aspectRatio: 16 / 9, borderRadius: 20, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="utensils" size={40} color={colors.textMuted} /></View>}
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 1.2 }}>{dish.countries.map((item) => item.name).join(' · ').toUpperCase()}</Text>
            {dish.aliases.length ? <Text style={muted}>Also called {dish.aliases.slice(0, 5).join(', ')}</Text> : null}
            {dish.description ? <Text style={muted}>{dish.description}</Text> : null}
            <Text style={{ ...muted, fontSize: 13 }}>{coverage}{dish.source === 'wikidata' ? ' · Dish record from Wikidata (CC0)' : ''}{dish.imageCredit ? ` · Photo: ${dish.imageCredit}` : ''}</Text>
          </View>
        </View>

        {dish.regional.length > 1 ? <View style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 20 }}>Regional and household versions</Text>
          <Text style={{ ...muted, fontSize: 14 }}>Explore regional and household versions of {dish.name}. A count is the published recipes filed under that country. None yet means that country has no published recipe.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {chip(`Everywhere · ${dish.recipes.length}`, !country, () => setCountry(''))}
            {dish.regional.map((item) => chip(`${item.name} · ${item.recipeIds.length ? `${item.recipeIds.length} ${item.recipeIds.length === 1 ? 'recipe' : 'recipes'}` : 'none yet'}`, country === item.code, () => setCountry(item.code)))}
          </View>
        </View> : null}

        {region && regionalPreparation(dish.name, region.name) ? (() => {
          const context = regionalPreparation(dish.name, region.name)!;
          return <View style={{ gap: 8, padding: 18, borderRadius: 18, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line }}>
            <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{context.label}</Text>
            <Text style={muted}>{context.note}</Text>
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(context.url)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Read the complete source recipe · {context.source}</Text></Pressable>
            <Text style={{ ...muted, fontSize: 13 }}>External recipe. An AI draft is a separate adaptation and has not been kitchen-tested.</Text>
          </View>;
        })() : null}

        <View style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 20 }}>{region ? `${dish.name} · ${region.name}` : 'Recipes'}</Text>
          {recipes.length ? <Text style={{ ...muted, fontSize: 14 }}>Each card is one recipe, with its own ingredients and method. A country can hold more than one.</Text> : null}
          {recipes.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{SORTS.map((item) => chip(item.label, sort === item.id, () => setSort(item.id)))}</View> : null}
          {recipes.map(({ recipe, review }) => {
            const missing = review ? review.missing.length + review.unknown.length : 0;
            return <View key={recipe.id} style={{ flexDirection: 'row', gap: 14, padding: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
              {recipe.image ? <Image source={{ uri: photo(recipe.image) }} style={{ width: 88, height: 88, borderRadius: 14 }} /> : <View style={{ width: 88, height: 88, borderRadius: 14, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="utensils" color={colors.textMuted} /></View>}
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{recipe.title}</Text>
                <Text style={{ ...muted, fontSize: 13 }}>{[recipe.sourceLabel, recipe.cuisine, cardTime(recipe), recipe.difficulty, `${recipe.ingredients?.length || 0} ingredients`].filter(Boolean).join(' · ')}</Text>
                {recipe.sourceLabel === 'AI-assisted' ? <Text style={{ ...muted, fontSize: 12 }}>AI-assisted draft · Regional accuracy unverified · Not kitchen-tested. Automatic checks look for a complete ingredient list, amounts, and steps that name heat and doneness. They do not establish that the recipe is safe or accurate.</Text> : null}
                {review ? <ReadinessBadge review={review} detail /> : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 2 }}>
                  <Pressable accessibilityRole="button" onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={{ minHeight: 40, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Open, plan or cook</Text></Pressable>
                  {review && review.missing.length ? <Pressable accessibilityRole="button" onPress={async () => setNote(await addPantryGroceries(recipe.id, review))} style={{ minHeight: 40, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Add missing to grocery list</Text></Pressable> : null}
                </View>
              </View>
            </View>;
          })}
          {!recipes.length ? <View style={{ gap: 14, padding: 18, borderRadius: 18, backgroundColor: colors.surfaceSoft }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{region ? `No published recipe from ${region.name} is available yet.` : `No published recipe for ${dish.name} is available yet.`}</Text>
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Create an AI-assisted draft</Text>
              <Text style={{ ...muted, fontSize: 14 }}>Choose your ingredients and cooking preferences. The draft will be labeled AI-assisted and has not been kitchen-tested. Selecting {region ? region.name : 'a country'} does not make it a traditional recipe.</Text>
              {writing ? <Text accessibilityLiveRegion="polite" style={muted}>Preparing {region?.name || ''} {dish.name}. This can take up to a minute.</Text> : null}
              <Button label={writing ? 'Preparing your recipe…' : region ? `Create ${region.name} ${dish.name} recipe` : `Create ${dish.name} recipe`} loading={writing} onPress={write} />
              {draftOpen ? <View style={{ gap: 10 }}>
                <Text style={{ ...muted, fontSize: 13 }}>Servings · {servings}. These choices are optional.</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Fewer servings" onPress={() => setServings((value) => Math.max(1, value - 1))} style={{ minHeight: 40, minWidth: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}><Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>−</Text></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel="More servings" onPress={() => setServings((value) => Math.min(12, value + 1))} style={{ minHeight: 40, minWidth: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}><Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>+</Text></Pressable>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {([['', 'No protein preference'], ['with', 'With protein'], ['without', 'No protein']] as const).map(([id, label]) => chip(label, protein === id, () => setProtein(id)))}
                  {([[0, 'No time limit'], [30, 'Up to 30 minutes'], [60, 'Up to 60 minutes']] as const).map(([id, label]) => chip(label, limit === id, () => setLimit(id)))}
                </View>
                <TextInput accessibilityLabel="Foods you have, optional" value={foods} onChangeText={setFoods} placeholder="Foods you have, optional" placeholderTextColor={colors.textMuted} maxLength={160} style={{ minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.text, backgroundColor: colors.surface }} />
                <Text style={{ ...muted, fontSize: 13 }}>Before it is saved, automatic checks look for a complete ingredient list, amounts, and steps that name heat and doneness. A blocked food-safety finding stops the save. Those checks do not verify regional accuracy, and the recipe has not been kitchen-tested.</Text>
                <Button label={writing ? 'Writing the draft…' : 'Write the draft'} loading={writing} onPress={write} />
              </View> : <Button label="Adjust servings, ingredients or time" variant="secondary" onPress={() => setDraftOpen(true)} />}
            </View>
            {elsewhere.length ? <View style={{ gap: 6 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Explore another version</Text>
              {elsewhere.slice(0, 4).map((recipe) => <Pressable key={recipe.id} accessibilityRole="button" onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>{recipe.title} — {recipe.sourceLabel === 'AI-assisted' ? 'AI-assisted draft' : 'published recipe available'}</Text></Pressable>)}
            </View> : null}
            <View style={{ gap: 6 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>{region ? `Share your ${region.name} version` : 'Share your version'}</Text>
              <Text style={{ ...muted, fontSize: 14 }}>Add your ingredients, method, and family or regional notes.</Text>
              <Button label={region ? `Share your ${region.name} version` : 'Share your version'} variant="secondary" onPress={() => router.push({ pathname: '/cookbook/create', params: { title: dish.name, cuisine: region?.name || '' } })} />
            </View>
          </View> : null}
          {note ? <Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontFamily: 'Figtree_500Medium' }}>{note}</Text> : null}
        </View>

        {dish.related.length ? <View style={{ gap: 8 }}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 20 }}>Related dishes</Text>
          <Text style={{ ...muted, fontSize: 14 }}>Listed in the catalog as related to {dish.name}. Not a version of it.</Text>
          {dish.related.map((hit) => <Pressable key={hit.id} accessibilityRole="button" onPress={() => router.push(hitHref(hit) as never)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{hit.name} <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular' }}>· {hit.countries.join(', ')}</Text></Text>
            <Icon name="chev" size={16} color={colors.textMuted} />
          </Pressable>)}
        </View> : null}
      </View> : null}
    </Status>
  </Page>;
}
