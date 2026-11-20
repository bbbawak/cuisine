import { submittedDishHit } from '../../../shared/dish-suggestions';
import { exactDishes } from '../../../shared/dish-identity';
import { cookingQuery } from '@/lib/cookingSession';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { DishDropdown, suggestKeys, useDishSuggest } from '@/features/search/DishSuggest';
import { hitHref } from '@/lib/dishSearch';
import { Icon } from '@/kit/Icon';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { parseSearchIntent } from '../../../shared/catalog-search';
import { interpretPlaceQuery } from '../../../shared/food-discovery';
import { writtenRecipeFor } from '@/lib/catalog';
import { openAssistant } from '@/features/assistant/openAssistant';
import { mealPairing } from '../../../shared/meal-pairing';
import { useTheme } from '@/theme/ThemeProvider';

// Five ways to ask, in the words a cook would use. Each is a real request the search understands.
export const SEARCH_IDEAS = [
  { name: 'What should I cook?', detail: 'Instant meal ideas' },
  { name: 'I have chicken, rice, tomatoes, and onions. Make me something Cameroonian tonight.', detail: 'Ingredients + culture' },
  { name: 'Show me Cameroonian dishes', detail: 'Explore a country' },
  { name: 'Find something healthy I can make in 20 minutes', detail: 'Time and taste together' },
];
const PLACEHOLDERS = [
  'Ask Cuisine anything about food or cooking…',
  'I have chicken, rice, tomatoes, and onions…',
  'Make me something Cameroonian tonight',
  'Show me Cameroonian dishes',
  'Dinner in 20 minutes',
];

export function HomeSearch({ onDark }: { onDark?: boolean }) {
  const router = useRouter();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [note, setNote] = useState('');
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The same worldwide dish predictions as Explore, from the shared search engine.
  const dish = useDishSuggest(open ? query : '');
  const show = open && query.trim().length > 0;
  const go = (text: string) => {
    const typed = text.trim();
    if (!typed) return;
    const request = cookingQuery(typed);
    // Hellos, small talk, and category asks (“what soup…”) belong to Chef, never Explore as a dish title.
    if (request.intent === 'social' || request.intent === 'recommend_category') {
      setNote('');
      setOpen(false);
      if (!openAssistant({ text: typed, listen: false })) router.push({ pathname: '/home/assistant', params: { q: typed } });
      return;
    }
    if (request.intent === 'pantry') { setNote(''); setOpen(false); router.push('/home/ingredients-discovery?pantry=1' as never); return; }
    if (request.intent === 'suggest') {
      setNote('');
      setOpen(false);
      openAssistant({ text: typed, listen: false });
      return;
    }
    if (request.intent === 'undecided') { setNote(request.reason); setOpen(false); return; }
    if (request.intent === 'refuse' || request.intent === 'contradiction' || request.intent === 'clarify') { setNote(request.reason); setOpen(false); return; }
    // Foods + a place stay in Chef/Explore so Cameroonian pantry asks keep the country.
    if (request.required.length && !request.dish && !request.excluded.length && !request.diet && !request.minutes && !request.technique && !request.price && !request.occasion && !(request as { country?: string }).country) {
      setNote(''); setOpen(false); router.push(`/home/ingredients-discovery?ingredients=${encodeURIComponent(request.required.join(','))}` as never); return;
    }
    if (request.required.length && (request as { country?: string }).country && !request.dish) {
      setNote(''); setOpen(false); openAssistant({ text: typed, listen: false }); return;
    }
    if (/^(?:help me\b|how (?:do|can|should) i\b|why (?:is|did|does)\b|can you\b|what (?:can|should|do) i\b)/i.test(typed)) {
      setNote('');
      setOpen(false);
      router.push({ pathname: '/home/assistant', params: { q: typed } });
      return;
    }
    if (/^(?:my .+ (?:is|turned out) (?:too salty|too spicy|too thin|too thick|too dry|too sweet)|how (?:can|do) i (?:fix|rescue)\b.+)[.?!]*$/i.test(typed)) {
      setNote('');
      setOpen(false);
      router.push({ pathname: '/home/assistant', params: { q: typed } });
      return;
    }
    const named = request.dish && exactDishes(request.dish).length ? request.dish : '';
    const limited = Boolean(request.excluded.length || request.required.length || request.diet || request.minutes || request.technique || request.price || request.occasion || request.servings);
    if (named && !limited) {
      setNote('');
      setOpen(false);
      const stored = exactDishes(named).find((dish: { recipeId?: string }) => dish.recipeId);
      if (stored?.recipeId) { router.push(`/home/recipe/${stored.recipeId}` as never); return; }
      const written = writtenRecipeFor(named);
      if (written) { router.push(`/home/recipe/${written.id}`); return; }
      router.push(`/explore?q=${encodeURIComponent(named)}&mode=all` as never);
      return;
    }
    const q = request.sentence || typed;
    setNote('');
    setOpen(false);
    if (mealPairing(q)) { router.push({ pathname: '/home/meal', params: { q } }); return; }
    const place = interpretPlaceQuery(q);
    if (!limited && place && 'code' in place && place.code && !place.clarify) { router.push({ pathname: '/home/dishes', params: { q } }); return; }
    const heard = parseSearchIntent({ q }) as { q?: string; time?: number | string; meal?: string; diet?: string; diets?: string[]; avoid?: string[] };
    if (Number(request.minutes) > 0) heard.time = request.minutes;
    if (request.meal && !heard.meal) heard.meal = request.meal;
    if (request.diet) {
      heard.diet = request.diet;
      heard.diets = [...new Set([...(heard.diets || []), request.diet].filter(Boolean))];
    }
    const cleaned = String(heard.q || '').trim();
    const written = limited || Number(heard.time) || heard.meal || heard.diet ? null : writtenRecipeFor(q);
    if (written) { router.push(`/home/recipe/${written.id}`); return; }
    const known = !limited && !Number(heard.time) && !heard.meal && !heard.diet ? exactDishes(q) : [];
    if (known.length === 1 && known[0].recipeId) { router.push(`/home/recipe/${known[0].recipeId}` as never); return; }
    if (known.length === 1) { router.push(`/home/dish/${known[0].id}` as never); return; }
    const asked = new URLSearchParams({ mode: 'all' });
    if (cleaned) asked.set('q', cleaned);
    if (Number(heard.time) > 0) asked.set('time', String(heard.time));
    if (heard.meal) asked.set('meal', heard.meal);
    if (heard.diet) asked.set('diet', heard.diet);
    if ((heard.avoid || []).length) asked.set('avoid', (heard.avoid || []).join(','));
    if (request.excluded?.length) asked.set('avoid', [...new Set([...(heard.avoid || []), ...request.excluded])].join(','));
    router.push(`/explore?${asked.toString()}`);
  };
  // Enter pressed while suggestions for this text are still loading waits for them, so a place or a
  // corrected spelling ("cameroon jellof") is not lost to a fast typist.
  const waitingSubmit = useRef(false);
  useEffect(() => {
    if (!waitingSubmit.current || dish.loading) return;
    waitingSubmit.current = false;
    submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dish.loading, dish.data]);
  const submit = () => {
    if (dish.loading && query.trim() && active < 0) { waitingSubmit.current = true; return; }
    const hit = show && active >= 0 ? dish.rows[active] : submittedDishHit(query, dish.data, dish.rows);
    // Suggestion data for exactly this query, e.g. { place: Cameroon, corrected: 'jollof' } for "cameroon jellof".
    const heard = dish.data as { query?: string; place?: { code?: string }; corrected?: string; didYouMean?: string } | null;
    const fresh = heard && String(heard.query || '').trim().toLowerCase() === query.trim().toLowerCase() ? heard : null;
    if (hit) {
      setOpen(false);
      router.push(hitHref(hit, query) as never);
    } else if (fresh?.place?.code && (fresh.corrected || fresh.didYouMean)) {
      // A place plus a dish searches that dish in that country instead of the generic dish page.
      setOpen(false);
      router.push(`/explore?q=${encodeURIComponent(fresh.corrected || fresh.didYouMean || query)}&country=${encodeURIComponent(fresh.place.code)}&mode=all` as never);
    } else if (query.trim()) {
      go(query);
    } else {
      router.push('/explore?mode=all');
    }
  };
  // Rotating examples teach what the box understands. They stop while the cook is typing, and hold still with reduced motion.
  const [hint, setHint] = useState(0);
  useEffect(() => {
    if (reduce || open || query) return undefined;
    const timer = setInterval(() => setHint((value) => (value + 1) % PLACEHOLDERS.length), 3600);
    return () => clearInterval(timer);
  }, [reduce, open, query]);
  const floating = onDark ? ({ position: 'absolute', top: 66, left: 0, right: 0, zIndex: 40 } as const) : null;
  const panel = { backgroundColor: colors.surface, borderRadius: 22, paddingVertical: 6, ...(onDark ? { shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 28, shadowOffset: { width: 0, height: 14 } } : null) };
  // Clear glass over the hero: food shows through. No backdrop blur.
  const clearSearch = onDark && Platform.OS === 'web'
    ? ({ backdropFilter: 'none', WebkitBackdropFilter: 'none' } as object)
    : null;
  const ink = onDark ? '#F6F3EB' : colors.text;
  const muted = onDark ? 'rgba(246,243,235,0.72)' : colors.textMuted;
  return <View style={{ gap: 8, zIndex: 30, position: 'relative' }}>
    <View style={[styles.search, {
      backgroundColor: onDark ? colors.clearDark : colors.surface,
      borderColor: open ? colors.terracotta : onDark ? colors.glassLine : 'transparent',
    }, onDark ? styles.searchLifted : null, clearSearch, reduce ? null : ({ transitionProperty: 'border-color', transitionDuration: '180ms' } as object)]}>
      <Icon name="search" size={20} color={muted} />
      <TextInput value={query} onChangeText={(value) => { setQuery(value); setOpen(true); setActive(-1); setNote(''); }} onFocus={() => { if (blurTimer.current) clearTimeout(blurTimer.current); setOpen(true); }} onBlur={() => { blurTimer.current = setTimeout(() => setOpen(false), 250); }} onSubmitEditing={submit} onKeyPress={(event) => { const key = event.nativeEvent.key; if (!show) return; if (key === 'ArrowDown' || key === 'ArrowUp') { event.preventDefault(); setActive((old) => suggestKeys(key, old, dish.rows.length)); } else if (key === 'Escape') setOpen(false); }} accessibilityLabel="Ask Cuisine anything about food or cooking" {...(Platform.OS === 'web' ? { role: 'searchbox' } : { accessibilityRole: 'search' as const })} placeholder={PLACEHOLDERS[hint]} placeholderTextColor={muted} returnKeyType="search" autoCorrect={false} maxLength={160} style={[styles.searchText, { color: ink, minWidth: 0, outlineStyle: 'none' } as object]} />
    </View>
    {note ? <View style={[onDark ? { backgroundColor: colors.surface, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 } : null]}><Text accessibilityLiveRegion="polite" style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 14, lineHeight: 20 }}>{note}</Text></View> : null}
    {open && !query.trim() ? <View style={[panel, floating]}>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13, paddingHorizontal: 16, paddingVertical: 8 }}>Say it the way you would to a friend</Text>
      {SEARCH_IDEAS.map((item) => <Pressable key={item.name} accessibilityRole="button" accessibilityLabel={`${item.name}, ${item.detail}`} onPress={() => { setQuery(item.name); go(item.name); }} style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? colors.surfaceSoft : 'transparent' })}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{item.name}</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 12, marginTop: 2 }}>{item.detail}</Text>
      </Pressable>)}
    </View> : null}
    {show ? <View style={floating}><DishDropdown query={query} data={dish.data} rows={dish.rows} loading={dish.loading} error={dish.error} active={active} onFill={(name) => { setQuery(name); setActive(-1); setOpen(true); }} onClose={() => setOpen(false)} onSearchRecipes={go} /></View> : null}
  </View>;
}

const styles = StyleSheet.create({
  search: { minHeight: 60, borderRadius: 999, borderWidth: 2, paddingLeft: 18, paddingRight: 18, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchLifted: { shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 30, shadowOffset: { width: 0, height: 16 } },
  searchText: { flex: 1, minHeight: 52, fontFamily: 'Figtree_500Medium', fontSize: 17 },
});
