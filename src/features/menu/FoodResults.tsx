import { countryOf, spreadCuisines } from '../../../shared/cuisine';
export { countryOf, spreadCuisines } from '../../../shared/cuisine';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi, Recipe } from '@/lib/chefApi';
import { RecipeGrid, Status } from '@/features/menu/ui';
import { rankRecipes } from '@/lib/rank';
import { useTheme } from '@/theme/ThemeProvider';
import { formatMinutes } from '@/lib/time';

function recipeSlug(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function mergeRecipes(primary: Recipe[], extras: Recipe[]) {
  const titles = new Set(primary.map((recipe) => recipeSlug(recipe.title)));
  const ids = new Set(primary.map((recipe) => recipe.id));
  const out = [...primary];
  extras.forEach((recipe) => {
    const slug = recipeSlug(recipe.title);
    if (!recipe.id || ids.has(recipe.id) || titles.has(slug)) return;
    ids.add(recipe.id);
    titles.add(slug);
    out.push(recipe);
  });
  const rank: Record<string, number> = { dish: 0, recipe: 1, variation: 2 };
  return out.sort((a, b) => (rank[a.family || ''] ?? 1) - (rank[b.family || ''] ?? 1) || a.title.localeCompare(b.title));
}

export function useFoodSearch(active: string) {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanding, setExpanding] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [searching, setSearching] = useState(false);
  const [shared, setShared] = useState<{ name: string; note: string } | null>(null);
  const [place, setPlace] = useState('');
  const [country, setCountry] = useState('All');
  const request = React.useRef(0);

  const load = useCallback(async () => {
    const id = request.current + 1;
    request.current = id;
    setLoading(true);
    setError('');
    setNote('');
    setExpanding(false);
    setSearching(Boolean(active));
    setShared(null);
    setPlace('');
    setCountry('All');
    try {
      if (!active) {
        if (id !== request.current) return;
        setRecipes([]);
        setLoading(false);
        return;
      }
      const body = await chefApi.search(active);
      if (id !== request.current) return;
      setShared(body.shared);
      setPlace(body.place || '');
      setRecipes(body.shared ? spreadCuisines(body.recipes) : body.recipes);
      setLoading(false);
      if (!body.expand) return;
      setExpanding(true);
      try {
        const extra = await chefApi.moreRecipes(active, body.recipes.map((item) => item.title));
        if (id !== request.current) return;
        const merged = mergeRecipes(body.recipes, extra.recipes);
        setRecipes(body.shared ? spreadCuisines(merged) : merged);
        if (!extra.recipes.length) setNote('No further recipes came back for that dish yet.');
      } catch {
        if (id === request.current) setNote('More recipes are not available right now. The dish above is ready.');
      } finally {
        if (id === request.current) setExpanding(false);
      }
    } catch {
      if (id !== request.current) return;
      setError('fail');
      setLoading(false);
      setExpanding(false);
    }
  }, [active]);

  useEffect(() => {
    load();
    return () => { request.current += 1; };
  }, [load]);

  async function loadMore() {
    if (!active || expanding) return;
    const id = request.current;
    setExpanding(true);
    setNote('');
    try {
      const extra = await chefApi.moreRecipes(active, recipes.map((item) => item.title));
      if (id !== request.current) return;
      if (!extra.recipes.length) setNote('No further recipes came back for that dish yet.');
      setRecipes((current) => {
        const merged = mergeRecipes(current, extra.recipes);
        return shared ? spreadCuisines(merged) : merged;
      });
    } catch {
      if (id === request.current) setNote('More recipes are not available right now.');
    } finally {
      if (id === request.current) setExpanding(false);
    }
  }

  return { recipes, loading, expanding, error, note, searching, shared, place, country, setCountry, reload: load, loadMore };
}

export function FoodResults({
  active,
  query,
  base,
  idleEmpty,
  food,
}: {
  active: string;
  query: string;
  base: string;
  idleEmpty: string;
  food: ReturnType<typeof useFoodSearch>;
}) {
  const { colors } = useTheme();
  const { recipes, loading, expanding, error, note, searching, shared, place, country, setCountry, reload, loadMore } = food;
  const visible = shared && country !== 'All' ? recipes.filter((recipe) => countryOf(recipe.cuisine || '') === country) : recipes;
  const countries = shared ? [...new Set(recipes.map((recipe) => countryOf(recipe.cuisine || '')).filter(Boolean))] : [];
  const dish = visible.filter((recipe) => recipe.family === 'dish');
  const others = visible.filter((recipe) => recipe.family === 'recipe' || (searching && recipe.family !== 'dish' && recipe.family !== 'variation'));
  const variations = visible.filter((recipe) => recipe.family === 'variation');
  const dishName = dish[0]?.dish || dish[0]?.title || active;
  const picks = !shared && !place && visible.length > 1 ? rankRecipes(visible) : null;
  const ordered = picks
    ? [...visible].sort((a, b) => {
      const placeOf = (recipe: Recipe) => (recipe.id === picks.bestId ? 0 : recipe.id === picks.quickestId ? 1 : 2);
      return placeOf(a) - placeOf(b) || a.title.localeCompare(b.title);
    })
    : visible;
  const rankNote = (recipe: Recipe) => {
    if (!picks) return '';
    if (recipe.id === picks.bestId) return 'Best match. The ingredient list and steps are the most complete. Ratings and views are not used.';
    if (recipe.id === picks.quickestId) return `Quickest. ${formatMinutes(recipe.minutes)} total.`;
    if (picks.groups.some((group) => group.ids.includes(recipe.id) && group.ids.includes(picks.bestId))) return 'Same ingredients as the best match. This submission stays separate.';
    return '';
  };
  const heading = { color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16, marginTop: 4 };

  return (
    <Status
      loading={loading}
      loadingLabel={active ? `Finding ${active}…` : 'Looking through the kitchen…'}
      error={error ? "Couldn't load recipes." : ''}
      empty={!loading && !error && recipes.length === 0 ? (query ? `No recipes called "${query}".` : idleEmpty) : ''}
      onRetry={reload}
    >
      {searching ? (
        <View style={{ gap: 12 }}>
          {shared ? (
            <View style={{ gap: 12 }}>
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>{shared.note}</Text>
              {countries.length > 1 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {['All', ...countries].map((item) => {
                    const selected = (item === 'All' ? 'All' : item) === (country === 'All' ? 'All' : country);
                    const label = item === 'All' ? 'All countries' : item;
                    return (
                      <Pressable key={item} accessibilityRole="button" onPress={() => setCountry(item === 'All' ? 'All' : item)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: selected ? colors.accentFill : colors.surface, borderColor: colors.line, borderWidth: 1 }}>
                        <Text style={{ color: selected ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold' }}>{label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              <RecipeGrid recipes={visible} base={base} />
            </View>
          ) : place ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>{`${place} dishes.`}</Text>
              <RecipeGrid recipes={recipes} base={base} />
            </View>
          ) : picks ? (
            <View style={{ gap: 8 }}>
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>
                {`${dishName} stays one dish. Best match is the most complete recipe. Quickest appears when another recipe is shorter.`}
              </Text>
              <RecipeGrid recipes={ordered} base={base} noteFor={rankNote} />
            </View>
          ) : (
            <>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>
            {`${dishName} stays one dish. The other cards are recipes and variations of it. Ask again for another batch.`}
          </Text>
          {dish.length ? (
            <View style={{ gap: 8 }}>
              <Text style={heading}>The dish</Text>
              <RecipeGrid recipes={dish} base={base} />
            </View>
          ) : null}
          {others.length ? (
            <View style={{ gap: 8 }}>
              <Text style={heading}>Other recipes</Text>
              <RecipeGrid recipes={others} base={base} />
            </View>
          ) : null}
          {variations.length ? (
            <View style={{ gap: 8 }}>
              <Text style={heading}>Variations</Text>
              <RecipeGrid recipes={variations} base={base} />
            </View>
          ) : null}
            </>
          )}
          {expanding ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{shared ? 'Finding recipes from other countries…' : 'Finding more recipes and variations…'}</Text> : null}
          <Button label={place ? 'More dishes from this country' : shared ? 'More countries and recipes' : 'More recipes and variations'} loading={expanding} onPress={loadMore} />
          {note ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{note}</Text> : null}
        </View>
      ) : (
        <RecipeGrid recipes={recipes} base={base} />
      )}
    </Status>
  );
}
