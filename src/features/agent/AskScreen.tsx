import { useLocalSearchParams, useRouter } from 'expo-router';
import { Photo } from '@/kit/Photo';
import { formatMinutes } from '@/lib/time';
import React, { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Page } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { Rise } from '@/kit/Motion';
import { requestJson } from '@/lib/http';
import { searchPublishedCatalog } from '@/lib/catalog';
import { kitchen } from '@/lib/kitchen';
import { getApiUrl } from '@/utils/api';
import { useTheme } from '@/theme/ThemeProvider';
import { cookHref } from '../../../shared/cook-flow';
import { mergeGroceries } from '../../../shared/grocery-merge';

type Card = { id: string; title: string; cuisine: string; minutes: number | null; image: string };
type Cook = { name: string; username: string; bio: string };
type Action = { type: 'add_groceries' | 'save_recipe' | 'start_cooking'; recipeId: string; title: string; items?: { name: string; amount: number | null; unit: string }[] };
type Turn = { role: 'user' | 'assistant'; content: string; recipes?: Card[]; cooks?: Cook[]; actions?: Action[] };

const STARTERS = ['What can I cook with what I have?', 'Something Cameroonian in under an hour', 'A quick vegetarian dinner', 'Find a cook who makes jollof'];

// Ask Cuisine: the agent looks things up and proposes; nothing in the kitchen changes until the cook
// taps Approve on a card here.
export function AskScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string; recipe?: string }>();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fallback, setFallback] = useState<Card[]>([]);
  const [done, setDone] = useState<Record<string, string>>({});
  const [signIn, setSignIn] = useState('');
  const asked = useRef(false);
  const scroller = useRef<ScrollView>(null);

  async function ask(question: string) {
    const message = question.trim();
    if (!message || busy) return;
    setBusy(true); setError(''); setInput('');
    const history = turns.map((turn) => ({ role: turn.role, content: turn.content }));
    setTurns((list) => [...list, { role: 'user', content: message }]);
    try {
      const life = await kitchen.life().catch(() => null);
      const pantry = (await kitchen.pantry().catch(() => [])).map((item) => ({ name: item.name, amount: item.amount, unit: item.unit }));
      const answer = await requestJson<{ reply: string; recipes: Card[]; cooks: Cook[]; actions: Action[] }>(`${getApiUrl()}/api/agent`, { method: 'POST', body: JSON.stringify({ message, history, pantry, life, context: params.recipe ? { recipeId: params.recipe } : {} }) }, 'Cuisine could not answer.', 60000);
      setTurns((list) => [...list, { role: 'assistant', content: answer.reply, recipes: answer.recipes, cooks: answer.cooks, actions: answer.actions }]);
    } catch (problem) {
      // Each answer uses the AI service, so asking needs an account; bring the question back after sign-in.
      if ((problem as { status?: number }).status === 401) { setSignIn(message); setTurns((list) => list.slice(0, -1)); return; }
      setInput(message);
      setError(problem instanceof Error ? problem.message : 'Cuisine could not answer just now.');
      searchPublishedCatalog({ q: message }, 0, '', 3).then((page) => setFallback((page.recipes || []).slice(0, 3).map((recipe) => ({ id: recipe.id, title: recipe.title, cuisine: recipe.cuisine || '', minutes: recipe.minutes ?? null, image: recipe.image || '' })))).catch(() => setFallback([]));
    } finally { setBusy(false); setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 50); }
  }
  useEffect(() => { if (!asked.current && params.q) { asked.current = true; void ask(String(params.q)); } }, [params.q]);

  async function approve(action: Action) {
    const key = `${action.type}:${action.recipeId}`;
    try {
      if (action.type === 'add_groceries') {
        const result = mergeGroceries(await kitchen.shop(), (action.items || []).map((item) => ({ ...item, id: `ask:${action.recipeId}:${item.name}` })));
        if (result.added.length || result.increased.length) await kitchen.saveShop(result.items);
        setDone((map) => ({ ...map, [key]: result.added.length || result.increased.length ? 'Added to your grocery list' : 'Already on your list' }));
      } else if (action.type === 'save_recipe') {
        const ids = await kitchen.saved();
        if (!ids.includes(action.recipeId)) await kitchen.saveSaved([...ids, action.recipeId]);
        setDone((map) => ({ ...map, [key]: 'Saved to your recipes' }));
      } else {
        router.push(cookHref(action.recipeId) as never);
      }
    } catch { setDone((map) => ({ ...map, [key]: 'That could not be changed. Try again.' })); }
  }

  return (
    <Page title="Ask Cuisine" bare>
      <ScrollView ref={scroller} contentContainerStyle={{ gap: 18, paddingBottom: 12 }} style={{ flexGrow: 0 }}>
        <Rise>
          <View style={{ gap: 6 }}>
            <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}><Icon name="sparkle" size={14} color={colors.accent} /><Text style={[styles.badgeText, { color: colors.accent }]}>Ask Cuisine</Text></View>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{params.recipe ? 'Ask about this recipe' : 'What are we cooking?'}</Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>Cuisine searches real recipes, checks your pantry and offers next steps. Nothing changes until you approve it.</Text>
          </View>
        </Rise>
        {!turns.length ? <View style={styles.starters}>{(params.recipe ? ['Can I cook this with what I have?', 'What can I use instead of an ingredient?', 'How long does this really take?'] : STARTERS).map((line) => <Pressable key={line} accessibilityRole="button" onPress={() => ask(line)} style={({ pressed }) => [styles.starter, { borderColor: colors.line, backgroundColor: pressed ? colors.accentSoft : colors.surface }]}><Text style={[styles.starterText, { color: colors.text }]}>{line}</Text></Pressable>)}</View> : null}
        {turns.map((turn, index) => turn.role === 'user'
          ? <View key={index} style={[styles.mine, { backgroundColor: colors.accentFill }]}><Text style={[styles.body, { color: colors.onAccent }]}>{turn.content}</Text></View>
          : <Rise key={index}><View style={{ gap: 12 }}>
            <Text style={[styles.body, { color: colors.text }]}>{turn.content}</Text>
            {turn.recipes?.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>{turn.recipes.map((recipe) => <Pressable key={recipe.id} accessibilityRole="button" accessibilityLabel={`Open ${recipe.title}`} onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              {recipe.image ? <Photo uri={recipe.image} width={320} style={styles.cardImage} /> : <View style={[styles.cardImage, { backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }]}><Icon name="leaf" color={colors.accent} /></View>}
              <Text style={[styles.cardTitle, { color: colors.text }]}>{recipe.title}</Text>
              <Text style={[styles.cardMeta, { color: colors.textMuted, paddingHorizontal: 12 }]}>{[recipe.cuisine, recipe.minutes ? formatMinutes(recipe.minutes) : ''].filter(Boolean).join(' · ')}</Text>
            </Pressable>)}</ScrollView> : null}
            {turn.cooks?.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{turn.cooks.map((cook) => <Pressable key={cook.username} accessibilityRole="button" onPress={() => router.push(`/studio/chef/${cook.username}`)} style={[styles.starter, { borderColor: colors.line, backgroundColor: colors.surface }]}><Text style={[styles.starterText, { color: colors.text }]}>@{cook.username}</Text></Pressable>)}</View> : null}
            {turn.actions?.map((action) => { const key = `${action.type}:${action.recipeId}`; return <View key={key} style={[styles.action, { backgroundColor: colors.surface, borderColor: colors.line }]}>
              <Text style={[styles.actionTitle, { color: colors.text }]}>{action.type === 'add_groceries' ? `Add missing items for ${action.title}` : action.type === 'save_recipe' ? `Save ${action.title}` : `Cook ${action.title} step by step`}</Text>
              {action.items?.length ? <Text style={[styles.cardMeta, { color: colors.textMuted }]}>{action.items.map((item) => [item.amount, item.unit, item.name].filter((part) => part !== null && part !== '').join(' ')).join(' · ')}</Text> : null}
              {done[key] ? <Text style={[styles.cardMeta, { color: colors.success }]}>{done[key]}</Text> : <View style={{ flexDirection: 'row', gap: 8 }}>
                <Pressable accessibilityRole="button" onPress={() => approve(action)} style={({ pressed }) => [styles.approve, { backgroundColor: colors.accentFill, opacity: pressed ? 0.9 : 1 }]}><Text style={[styles.approveText, { color: colors.onAccent }]}>{action.type === 'add_groceries' ? 'Add to grocery list' : action.type === 'save_recipe' ? 'Save' : 'Start cooking'}</Text></Pressable>
                <Pressable accessibilityRole="button" onPress={() => setDone((map) => ({ ...map, [key]: 'Not added' }))} style={styles.dismiss}><Text style={[styles.approveText, { color: colors.textMuted }]}>Not now</Text></Pressable>
              </View>}
            </View>; })}
          </View></Rise>)}
        {signIn ? <View style={[styles.action, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <Text style={[styles.actionTitle, { color: colors.text }]}>Sign in to ask Cuisine</Text>
          <Text style={[styles.cardMeta, { color: colors.textMuted }]}>Answers use the AI service, so the assistant is for signed-in cooks. Your question will be waiting.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/sign-in', params: { returnTo: `/home/ask?q=${encodeURIComponent(signIn)}${params.recipe ? `&recipe=${encodeURIComponent(String(params.recipe))}` : ''}` } })} style={({ pressed }) => [styles.approve, { alignSelf: 'flex-start', backgroundColor: colors.accentFill, opacity: pressed ? 0.9 : 1 }]}><Text style={[styles.approveText, { color: colors.onAccent }]}>Sign in</Text></Pressable>
        </View> : null}
        {busy ? <Text style={[styles.sub, { color: colors.textMuted }]}>Looking through recipes and your kitchen…</Text> : null}
        {error ? <View style={{ gap: 8 }}>
          <Text accessibilityLiveRegion="polite" style={[styles.sub, { color: colors.error }]}>{error} Your question is still in the box.</Text>
          <Pressable accessibilityRole="button" onPress={() => { const again = [...turns].reverse().find((turn) => turn.role === 'user')?.content || input; setTurns((list) => list[list.length - 1]?.role === 'user' ? list.slice(0, -1) : list); void ask(again); }} style={({ pressed }) => [styles.approve, { alignSelf: 'flex-start', backgroundColor: colors.accentFill, opacity: pressed ? 0.9 : 1 }]}><Text style={[styles.approveText, { color: colors.onAccent }]}>Try again</Text></Pressable>
          {fallback.length ? <View style={{ gap: 6 }}><Text style={[styles.actionTitle, { color: colors.text }]}>Published recipes that match your question</Text>{fallback.map((recipe) => <Pressable key={recipe.id} accessibilityRole="button" onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={[styles.starterText, { color: colors.accent }]}>{recipe.title}{recipe.minutes ? ` · ${formatMinutes(recipe.minutes)}` : ''}</Text></Pressable>)}</View> : null}
        </View> : null}
      </ScrollView>
      <View style={[styles.composer, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <TextInput accessibilityLabel="Ask Cuisine" value={input} onChangeText={setInput} onSubmitEditing={() => ask(input)} placeholder="Ask about a dish, your pantry or a cook…" placeholderTextColor={colors.textMuted} style={[styles.input, { color: colors.text }]} />
        <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!input.trim() || busy} onPress={() => ask(input)} style={[styles.send, { backgroundColor: input.trim() && !busy ? colors.accentFill : colors.skeleton }]}><Icon name="arrowUp" size={18} color={input.trim() && !busy ? colors.onAccent : colors.textMuted} /></Pressable>
      </View>
      <Text style={[styles.fine, { color: colors.textMuted }]}>Uses your saved pantry and household food rules for each answer. It is not stored with the question.</Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  badgeText: { fontFamily: 'Figtree_700Bold', fontSize: 12 },
  title: { fontFamily: 'Figtree_700Bold', fontSize: 30, lineHeight: 36, letterSpacing: -0.5 },
  sub: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 },
  body: { fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24 },
  starters: { gap: 8 },
  starter: { alignSelf: 'flex-start', minHeight: 42, borderRadius: 21, borderWidth: 1, paddingHorizontal: 16, justifyContent: 'center' },
  starterText: { fontFamily: 'Figtree_600SemiBold', fontSize: 14 },
  mine: { alignSelf: 'flex-end', maxWidth: '85%', borderRadius: 20, borderBottomRightRadius: 6, paddingHorizontal: 16, paddingVertical: 10 },
  card: { width: 170, borderRadius: 18, borderWidth: 1, overflow: 'hidden', paddingBottom: 12, gap: 4 },
  cardImage: { width: '100%', height: 110 },
  cardTitle: { fontFamily: 'Figtree_700Bold', fontSize: 15, lineHeight: 20, paddingHorizontal: 12, marginTop: 6 },
  cardMeta: { fontFamily: 'Figtree_500Medium', fontSize: 13, lineHeight: 18, paddingHorizontal: 0 },
  action: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 10 },
  actionTitle: { fontFamily: 'Figtree_700Bold', fontSize: 15 },
  approve: { minHeight: 42, borderRadius: 21, paddingHorizontal: 18, justifyContent: 'center' },
  approveText: { fontFamily: 'Figtree_700Bold', fontSize: 14 },
  dismiss: { minHeight: 42, paddingHorizontal: 10, justifyContent: 'center' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 28, borderWidth: 1, paddingLeft: 18, paddingRight: 6, minHeight: 56 },
  input: { flex: 1, fontFamily: 'Figtree_400Regular', fontSize: 15, minHeight: 44 },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  fine: { fontFamily: 'Figtree_400Regular', fontSize: 12, lineHeight: 17, textAlign: 'center' },
});
