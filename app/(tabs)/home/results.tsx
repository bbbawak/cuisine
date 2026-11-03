import {IngredientDiscoveryScreen} from '@/features/search/IngredientDiscoveryScreen';
import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import { chefApi, Recipe } from '@/lib/chefApi';
import { kitchen, PantryItem } from '@/lib/kitchen';
import { applyStock } from '@/lib/pantry';
import { blockedReason } from '@/lib/safety';
import { GatherFoods, FoodPile } from '@/features/menu/GatherFoods';
import { Page, RecipeGrid, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function ResultsScreen(){const params=useLocalSearchParams<{ingredients?:string;pantry?:string}>();return params.ingredients||params.pantry==='1'?<IngredientDiscoveryScreen/>:<LegacyResultsScreen/>;}

function LegacyResultsScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ diet?: string; cuisine?: string; time?: string; difficulty?: string; ingredients?: string; pantry?: string }>();
  const maxMinutes = Number(params.time) || 0;
  const ingredients = params.ingredients ? String(params.ingredients).split(',').filter(Boolean) : [];
  const fromPantry = params.pantry === '1';
  const [stock, setStock] = useState<PantryItem[]>([]);
  const [stockReady, setStockReady] = useState(!fromPantry);
  const [gathered, setGathered] = useState(false);
  useEffect(() => {
    if (!fromPantry) return undefined;
    let live = true;
    kitchen.pantry().then((rows) => {
      if (!live) return;
      setStock(rows);
      setStockReady(true);
    });
    return () => {
      live = false;
    };
  }, [fromPantry]);
  const load = useCallback(async () => {
    const life = await kitchen.life();
    const result = ingredients.length
      ? await chefApi.byIngredients(ingredients)
      : await chefApi.byFilters({
        diet: params.diet,
        cuisine: params.cuisine,
        time: params.time,
        difficulty: params.difficulty,
        life,
      });
    const hidden = (result.recipes || []).flatMap((recipe) => {
      const reason = blockedReason(recipe, life);
      return reason ? [{ id: recipe.id, title: recipe.title, reason }] : [];
    });
    return { recipes: (result.recipes || []).filter((recipe) => !blockedReason(recipe, life)), hidden };
  }, [params.diet, params.cuisine, params.time, params.difficulty, params.ingredients]);
  const { data, error, loading, reload } = useLoad(load);
  const recipes = (data?.recipes || [])
    .filter((recipe) => !maxMinutes || (recipe.minutes && recipe.minutes <= maxMinutes))
    .map((recipe) => applyStock(recipe, fromPantry ? stock : []));
  const byMissing = (left: Recipe, right: Recipe) => (left.availability?.missing.length || 0) - (right.availability?.missing.length || 0);
  const cook = recipes.filter((recipe) => recipe.availability?.status === 'cook').sort(byMissing);
  const almost = recipes.filter((recipe) => recipe.availability?.status === 'almost').sort(byMissing);
  const explore = recipes.filter((recipe) => recipe.availability?.status === 'explore').sort(byMissing);
  const have = ingredients.join(',');
  const filters = [params.diet, params.cuisine, params.time, params.difficulty].map(one).filter(Boolean);
  const piles: FoodPile[] = fromPantry
    ? [
      { label: 'Fridge', items: uniqueNames(stock, 'fridge') },
      { label: 'Freezer', items: uniqueNames(stock, 'freezer') },
      { label: 'Pantry', items: uniqueNames(stock, 'pantry') },
    ]
    : ingredients.length
      ? [{ label: 'Your foods', items: ingredients }]
      : filters.length
        ? [{ label: 'Your search', items: filters }]
        : [];
  const canGather = piles.some((pile) => pile.items.length);
  const showGather = canGather && stockReady && !gathered;
  const noteFor = (recipe: Recipe) => {
    const availability = recipe.availability;
    if (!availability) return '';
    if (availability.quantityNote) return availability.quantityNote;
    const count = availability.missing.length;
    const assumed = availability.assumed.length ? ` Not in your picks: ${availability.assumed.join(', ')}. Those are assumed, not counted as yours.` : '';
    if (availability.status === 'cook') {
      const prefix = availability.variation === 'simplified' ? 'Simplified. ' : '';
      const picked = availability.used.length ? `You picked ${availability.used.join(', ')}.` : 'You picked the foods this recipe lists.';
      return `${prefix}Missing ${count}. ${picked}${assumed}`;
    }
    if (availability.definingMissing.length) {
      const rest = availability.missing.filter((name) => !availability.definingMissing.includes(name));
      return `Missing ${count}. Essential: ${availability.definingMissing.join(', ')}${rest.length ? `. Also ${rest.join(', ')}` : ''}`;
    }
    return `Missing ${count}. ${availability.missing.join(', ')}`;
  };
  return (
    <Page title={ingredients.length ? 'What you can cook' : 'Meals'} subtitle={ingredients.length ? `Using ${ingredients.join(', ')}` : 'Recipes for your filters'}>
      {showGather ? <GatherFoods groups={piles} onDone={() => setGathered(true)} /> : (
      <Status
        loading={loading || (fromPantry && !stockReady)}
        loadingLabel={fromPantry ? 'Combining your fridge, freezer, and pantry…' : ingredients.length ? 'Finding meals you can cook with these…' : 'Finding recipes…'}
        error={error ? "Couldn't generate recipes." : ''}
        empty={!loading && !showGather && !error && recipes.length === 0 ? (ingredients.length ? 'No meals came back for those ingredients.' : maxMinutes ? `No written recipe is within ${maxMinutes} minutes.` : 'No written recipe matched. A dish name without a recipe is not listed here.') : ''}
        onRetry={reload}
      >
        {ingredients.length ? (
          <>
            <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 22 }}>Cook now</Text>
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>Missing 0 means every listed food was in your picks. Salt, oil, and water are not yours unless you picked them. They are named as assumptions and are not counted.</Text>
            {cook.length ? (
              <RecipeGrid recipes={cook} base="/home/recipe" have={have} noteFor={noteFor} />
            ) : (
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>Nothing here can be cooked from only what you picked.</Text>
            )}
            {almost.length ? <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 22, marginTop: 8 }}>Almost ready</Text> : null}
            {almost.length ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>Sorted from the fewest foods missing. One or two are missing, and the dish is still the dish.</Text> : null}
            {almost.length ? <RecipeGrid recipes={almost} base="/home/recipe" have={have} noteFor={noteFor} /> : null}
            {explore.length ? <Text style={{ color: colors.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 22, marginTop: 8 }}>Explore more</Text> : null}
            {explore.length ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>Sorted from the fewest foods missing. A defining ingredient is missing, or the recipe needs three or more foods.</Text> : null}
            {explore.length ? <RecipeGrid recipes={explore} base="/home/recipe" have={have} noteFor={noteFor} /> : null}
          </>
        ) : (
          <RecipeGrid recipes={recipes} base="/home/recipe" />
        )}
        {data?.hidden?.length ? (
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>
            Left out: {data.hidden.slice(0, 4).map((item) => `${item.title}. ${item.reason}`).join(' ')} Only written ingredient names were checked. This is not an allergy-safe label.
          </Text>
        ) : null}
      </Status>
      )}
    </Page>
  );
}

function one(value?: string | string[]) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && raw !== 'undefined' ? raw : '';
}

function uniqueNames(stock: PantryItem[], location: string) {
  return [...new Set(stock.filter((item) => (item.location || 'pantry') === location).map((item) => item.name).filter(Boolean))];
}
