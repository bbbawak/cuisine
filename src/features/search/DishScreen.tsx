import { useLocalSearchParams, useRouter } from 'expo-router';
import { useWindowDimensions } from '@/kit/appWindow';
import { Photo } from '@/kit/Photo';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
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
import { dishRecipePlan } from '../../../shared/dish-recipe-plan';
import { explainPhotoCredit } from '../../../shared/licensed-dish-photo';
import { withCountryRecipes } from '../../../shared/country-recipes';
import { recipes as writtenRecipes } from '../../../backend/data.js';
import { shippedRecipesForDish } from '../../../shared/shipped-recipes.js';
import { Linking } from 'react-native';
import { usePantryInventory } from './usePantryInventory';

type Sort = 'best' | 'fastest' | 'fewest' | 'easiest';
const SORTS: { id: Sort; label: string }[] = [{ id: 'best', label: 'Best match' }, { id: 'fastest', label: 'Fastest' }, { id: 'fewest', label: 'Fewest ingredients' }, { id: 'easiest', label: 'Easiest' }];
const LEVEL: Record<string, number> = { easy: 0, medium: 1, hard: 2 };
const photo = (image: string) => image.startsWith('/media/') ? `${getApiUrl()}${image}` : image;
const pendingDrafts = new Map<string, ReturnType<typeof writePublicRecipe>>();

// A canonical dish: where it is cooked, every published recipe for it, and an AI-assisted recipe when none exists.
export function DishScreen() {
  const { id, country: picked, q: askedQuery } = useLocalSearchParams<{ id: string; country?: string; q?: string }>();
  const { colors } = useTheme();
  const router = useRouter();
  const wide = useWindowDimensions().width >= 900;
  // Keep the real reason when loading fails, so the page can say what happened instead of blaming the connection.
  const [why, setWhy] = useState('');
  const load = useCallback(() => loadDish(String(id)).then((page) => {
    const stored = shippedRecipesForDish(String(id));
    const have = new Set((page.recipes || []).map((recipe) => recipe.id));
    const recipes = [...(page.recipes || []), ...stored.filter((recipe) => !have.has(recipe.id))];
    return withCountryRecipes({ ...page, recipes }, writtenRecipes) as DishPage;
  }).catch((reason) => { setWhy(reason instanceof Error ? reason.message : ''); throw reason; }), [id]);
  const guessName = String(id || '').replace(/^wd-/, '').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const { data: dish, loading, error, reload } = useLoad<DishPage>(load);
  const inventory = usePantryInventory();
  const stock = inventory.data?.stock || [];
  const [country, setCountry] = useState(String(picked || ''));
  const [sort, setSort] = useState<Sort>('best');
  const [attempt, setAttempt] = useState(0);
  const [asked, setAsked] = useState('');
  const [note, setNote] = useState('');
  const [choices, setChoices] = useState<{ label?: string; name?: string }[]>([]);
  const [failed, setFailed] = useState(false);
  const region = dish?.regional.find((item) => item.code === country);
  const request = String(askedQuery || '').trim();
  const plan = dish ? dishRecipePlan({ dishName: dish.name, recipes: dish.recipes || [], query: request }) : null;
  useEffect(() => { setCountry(String(picked || '')); }, [picked, id]);
  useEffect(() => { setNote(''); setChoices([]); setAttempt(0); setAsked(''); }, [country, dish?.id, request]);
  useEffect(() => {
    if (!dish || !plan || plan.action !== 'prepare' || asked) return;
    setAsked(plan.prepare);
  }, [dish, plan, asked]);
  const recipes = useMemo(() => {
    const list = (dish?.recipes || []).filter((recipe) => !region || region.recipeIds.includes(recipe.id)).map((recipe) => ({ recipe, review: stock.length ? pantryReadiness(recipe, stock, { assumeStaples: inventory.data?.preferences.assumeStaples }) : null }));
    const minutes = (recipe: { minutes?: number }) => Number(recipe.minutes) || Infinity;
    if (sort === 'fastest') list.sort((a, b) => minutes(a.recipe) - minutes(b.recipe));
    if (sort === 'fewest') list.sort((a, b) => (a.recipe.ingredients?.length || 0) - (b.recipe.ingredients?.length || 0));
    if (sort === 'easiest') list.sort((a, b) => (LEVEL[String(a.recipe.difficulty).toLowerCase()] ?? 3) - (LEVEL[String(b.recipe.difficulty).toLowerCase()] ?? 3));
    return list;
  }, [dish, region, sort, stock, inventory.data]);
  const draftKey = asked && dish && plan?.action === 'prepare' ? `${dish.id}|${asked}|${attempt}` : '';
  useEffect(() => {
    if (!draftKey || !dish) return;
    const place = region?.name || dish.countries[0]?.name || '';
    let live = true;
    setNote('');
    const existing = pendingDrafts.get(draftKey);
    const job = existing || writePublicRecipe(asked, { place, servings: 4 });
    if (!existing) pendingDrafts.set(draftKey, job);
    job.then((recipe) => { if (live) router.replace(`/home/recipe/${recipe.id}`); })
      .catch((reason) => {
        if (!live) return;
        const options = reason && typeof reason === 'object' && Array.isArray((reason as { clarifications?: unknown[] }).clarifications) ? (reason as { clarifications: { label?: string; name?: string }[] }).clarifications : [];
        setChoices(options);
        setNote(reason instanceof Error ? reason.message : 'The recipe could not be written. Please try again.');
      })
      .finally(() => { if (pendingDrafts.get(draftKey) === job) pendingDrafts.delete(draftKey); });
    return () => { live = false; };
  }, [draftKey, dish, region?.name, router]);
  const isDraft = (recipe: { source?: string; sourceLabel?: string; aiAssisted?: boolean }) => recipe.aiAssisted === true || recipe.source === 'generated' || recipe.sourceLabel === 'AI-assisted';
  const publishedCount = (dish?.recipes || []).filter((recipe) => !isDraft(recipe)).length;
  const recipeCount = dish?.recipes.length || 0;
  const coverage = !dish ? '' : plan?.action === 'prepare' ? (note ? 'The AI-assisted draft could not be prepared. No other dish was substituted.' : `Preparing ${asked || plan.prepare}. AI-assisted. Not kitchen-tested.`) : recipeCount ? `${recipeCount} ${recipeCount === 1 ? 'recipe' : 'recipes'}${publishedCount < recipeCount ? ` · ${recipeCount - publishedCount} AI-assisted` : ''}` : 'No stored recipe yet';
  const credit = dish?.imageCredit ? explainPhotoCredit(dish.imageCredit, dish.name) : '';
  const shown = plan?.action === 'prepare' ? [] : recipes.filter(({ recipe }) => !plan?.matches.length || plan.matches.some((item) => item.id === recipe.id));
  const chipName = (item: { name: string; recipeIds: string[] }) => {
    const rows = (dish?.recipes || []).filter((recipe) => item.recipeIds.includes(recipe.id));
    const published = rows.filter((recipe) => !isDraft(recipe)).length;
    if (published) return `${item.name} · ${published} ${published === 1 ? 'recipe' : 'recipes'}`;
    if (rows.length) return `${item.name} · ${rows.length} AI-assisted ${rows.length === 1 ? 'recipe' : 'recipes'}`;
    return item.name;
  };
  const chip = (label: string, on: boolean, onPress: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 999, backgroundColor: on ? colors.accentFill : colors.accentSoft }}>
    <Text style={{ color: on ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{on ? '✓ ' : ''}{label}</Text>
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
          <View style={{ width: wide ? 360 : '100%', gap: 8 }}>
            {dish.image && !failed ? <Photo uri={photo(dish.image)} width={640} onError={() => setFailed(true)} accessibilityLabel={dish.imageLabel || dish.name} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 20 }} />
              : <View style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 20, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="utensils" size={40} color={colors.textMuted} /></View>}
            {credit ? <Text accessibilityLabel="Photo credit" style={{ ...muted, fontSize: 13 }}>Photo credit. {credit}</Text> : null}
          </View>
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 14, letterSpacing: 0 }}>{dish.countries.map((item) => item.name).join(' · ')}</Text>
            {dish.aliases.length ? <Text style={muted}>Also called {dish.aliases.slice(0, 5).join(', ')}</Text> : null}
            {dish.description ? <Text style={muted}>{dish.description}</Text> : null}
            <Text style={{ ...muted, fontSize: 13 }}>{coverage}{dish.source === 'wikidata' ? ' · Dish record from Wikidata (CC0)' : ''}</Text>
          </View>
        </View>

        {dish.regional.length > 1 ? <View style={{ gap: 10 }}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 20 }}>Regional and household versions</Text>
          <Text style={muted}>Choose a country to open its recipes. AI-assisted recipes carry a source label.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {chip(`Everywhere · ${recipeCount}`, !country, () => { setCountry(''); router.setParams({ country: '' }); })}
            {dish.regional.map((item) => chip(chipName(item), country === item.code, () => { setCountry(item.code); router.setParams({ country: item.code }); }))}
          </View>
        </View> : null}

        <View style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 28 }}>{region ? `${region.name} ${dish.name}` : 'Recipes'}</Text>
          {region && regionalPreparation(dish.name, region.name)?.intro ? <Text style={muted}>{regionalPreparation(dish.name, region.name)?.intro}</Text> : null}
          {region && regionalPreparation(dish.name, region.name) ? (() => {
            const context = regionalPreparation(dish.name, region.name)!;
            const host = context.source.split('·')[0].trim();
            return <View style={{ gap: 8, padding: 18, borderRadius: 22, backgroundColor: colors.accentSoft, borderWidth: 0 }}>
              <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>From {host}</Text>
              <Text style={muted}>{context.summary || context.note}</Text>
              <Pressable accessibilityRole="link" onPress={() => Linking.openURL(context.url)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>View recipe on {host} ↗</Text></Pressable>
              <Text style={{ ...muted, fontSize: 13 }}>External recipe.</Text>
            </View>;
          })() : null}
          {shown.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{SORTS.map((item) => chip(item.label, sort === item.id, () => setSort(item.id)))}</View> : null}
          {shown.map(({ recipe, review }) => {
            return <View key={recipe.id} style={{ flexDirection: 'row', gap: 14, padding: 12, borderRadius: 22, borderWidth: 0, backgroundColor: colors.accentSoft }}>
              {recipe.image ? <Photo uri={photo(recipe.image)} style={{ width: 88, height: 88, borderRadius: 14 }} /> : <View style={{ width: 88, height: 88, borderRadius: 14, backgroundColor: colors.surfaceSoft, alignItems: 'center', justifyContent: 'center' }}><Icon name="utensils" color={colors.textMuted} /></View>}
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{recipe.title}</Text>
                <Text style={{ ...muted, fontSize: 13 }}>{[isDraft(recipe) ? '' : recipe.sourceLabel, recipe.cuisine, cardTime(recipe), recipe.difficulty, `${recipe.ingredients?.length || 0} ingredients`].filter(Boolean).join(' · ')}</Text>
                {isDraft(recipe) ? <Text style={{ ...muted, fontSize: 13 }}>AI-assisted · Not kitchen-tested</Text> : null}
                {review ? <ReadinessBadge review={review} detail /> : null}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 2 }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Open ${recipe.title}`} onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={{ minHeight: 40, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Open recipe</Text></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Recipe notes for ${recipe.title}`} onPress={() => router.push({ pathname: '/cookbook/create', params: { title: recipe.title, cuisine: recipe.cuisine || region?.name || '' } })} style={{ minHeight: 40, justifyContent: 'center' }}><Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>Recipe notes</Text></Pressable>
                  {review && review.missing.length ? <Pressable accessibilityRole="button" onPress={async () => setNote(await addPantryGroceries(recipe.id, review))} style={{ minHeight: 40, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Add missing to grocery list</Text></Pressable> : null}
                </View>
              </View>
            </View>;
          })}
          {plan?.action === 'prepare' ? <View style={{ gap: 8, padding: 18, borderRadius: 18, backgroundColor: colors.surfaceSoft }}>
            <Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{note ? 'The draft was not saved.' : `Preparing ${asked || dish.name}`}</Text>
            <Text style={muted}>{note || 'Writing an AI-assisted draft for this dish. It will be labeled, and it is not kitchen-tested. Another dish is not substituted.'}</Text>
            {choices.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{choices.map((choice) => {
              const label = choice.label || choice.name || '';
              return label ? <Button key={label} label={label} onPress={() => { setChoices([]); setNote(''); setAsked(label); setAttempt((value) => value + 1); }} /> : null;
            })}</View> : null}
            {note && !choices.length ? <Button label="Try again" onPress={() => { setNote(''); setAttempt((value) => value + 1); }} /> : null}
          </View> : null}
          {plan?.others.length ? <View style={{ gap: 8 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Other versions</Text>
            <Text style={muted}>These are different preparations. They are not a substitute for {request || dish.name}.</Text>
            {plan.others.map((recipe) => <Pressable key={recipe.id} accessibilityRole="button" onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>{recipe.title}</Text></Pressable>)}
          </View> : null}
          <View style={{ gap: 6, paddingTop: 8 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Have your own preparation?</Text>
            <Text style={muted}>Share your recipe and family or regional notes.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/cookbook/create', params: { title: dish.name, cuisine: region?.name || '' } })} style={{minHeight:44,justifyContent:'center'}}><Text style={{...muted,color:colors.accent}}>＋ Add your recipe or notes</Text></Pressable>
          </View>
          {note && plan?.action !== 'prepare' ? <Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontFamily: 'Figtree_500Medium' }}>{note}</Text> : null}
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
