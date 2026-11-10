import { useLocalSearchParams, useRouter } from 'expo-router';
import { formatMinutes } from '@/lib/time';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { LiveVoiceCoach } from '@/features/voice/LiveVoiceCoach';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { kitchen, PantryItem } from '@/lib/kitchen';
import { addPantryGroceries } from '@/lib/pantryGroceries';
import { requestJson } from '@/lib/http';
import { searchPublishedCatalog } from '@/lib/catalog';
import type { Recipe } from '@/lib/chefApi';
import { getApiUrl } from '@/utils/api';
import { pantryReadiness } from '../../../shared/pantry-match';
import { recordEvent } from '@/lib/events';
import { Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

type Line = { role: 'user' | 'assistant'; content: string };
type CookOption = { id: string; title: string; cuisine: string; minutes: number | null; author: string; label: string; missing: { name: string; text: string }[]; unknown: string[] };
type CookProposal = { understood: { place: string; minutes: number | null; ingredients: string[] }; notes: string[]; options: CookOption[]; longer: CookOption[] };
type Heard = {
  lang: string;
  start: () => void;
  onresult: ((event: { results: { 0?: { 0?: { transcript?: string } } } }) => void) | null;
  onerror: (() => void) | null;
};

export function AssistantChat({ title, subtitle }: { title: string; subtitle: string }) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hearing, setHearing] = useState(false);
  const [proposal, setProposal] = useState<CookProposal | null>(null);
  // Published recipes that match the question, shown when the assistant cannot answer.
  const [fallback, setFallback] = useState<Recipe[]>([]);
  const [notice, setNotice] = useState('');
  const asked = useRef(false);
  const sending = useRef(false);
  const params = useLocalSearchParams<{ q?: string; recipe?: string; voice?: string }>();
  const router = useRouter();


  async function send(spoken?: string, retry = false) {
    if (sending.current) return;
    const content = (spoken ?? text).trim();
    if (!content) return;
    sending.current = true;
    const history: Line[] = retry ? lines : [...lines, { role: 'user', content }];
    setLines(history);
    if (!spoken) setText('');
    setBusy(true);
    setError('');
    setFallback([]);
    try {
      const notes = await kitchen.notes();
      const messages = [
        ...(notes ? [{role:'user',content:`Cook-provided context: ${notes}`.slice(0,2000)}] : []),
        ...history.slice(-8),
      ];
      const pantry = await kitchen.pantry();
      const planned = await requestJson<{ kind: string; proposal?: CookProposal }>(`${getApiUrl()}/api/agent/cook`, { method: 'POST', body: JSON.stringify({ message: content, recipeId: params.recipe || '', pantry: pantry.map((item: PantryItem) => ({ name: item.name, amount: item.amount, unit: item.unit, uncertain: item.uncertain })) }) }, 'Could not plan that.', 12000).catch(() => ({ kind: 'chat', proposal: undefined }));
      if (planned.kind === 'plan' && planned.proposal) {
        setProposal(planned.proposal);
        setLines([...history, { role: 'assistant', content: 'Here is what the published recipes and your pantry can support. Nothing is added until you choose it.' }]);
      } else {
        setProposal(null);
        const result = await chefApi.assistant(messages);
        setLines([...history, { role: 'assistant', content: result.reply }]);
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '';
      setError(/sign in/i.test(message)
        ? 'Chatting with AI Cook needs an account. Your question is saved above. Sign in to ask it, or open a published recipe below.'
        : 'Cuisine could not answer right now. Your question is saved above. Retry, or open a published recipe below.');
      searchPublishedCatalog({ q: content } as never, 0).then((found) => setFallback((found.recipes || []).filter((recipe: Recipe) => recipe.source !== 'historical' && (recipe.steps || []).length > 0).slice(0, 3))).catch(() => setFallback([]));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function speak() {
    if (Platform.OS !== 'web') {
      setError('Voice typing is available in the browser.');
      return;
    }
    const recognition = window as unknown as { SpeechRecognition?: new () => Heard; webkitSpeechRecognition?: new () => Heard };
    const Ctor = recognition.SpeechRecognition || recognition.webkitSpeechRecognition;
    if (!Ctor) {
      setError('This browser cannot hear you. Type the question instead.');
      return;
    }
    const heard = new Ctor();
    heard.lang = 'en-US';
    heard.onresult = (event) => {
      const said = event.results[0]?.[0]?.transcript || '';
      setHearing(false);
      if (said) send(said);
    };
    heard.onerror = () => {
      setHearing(false);
      setError('The microphone did not catch that. Type the question instead.');
    };
    setHearing(true);
    setError('');
    heard.start();
  }

  useEffect(() => {
    const question = typeof params.q === 'string' ? params.q : '';
    if (!question || asked.current) return;
    asked.current = true;
    setText(question);
    void send(question);
  }, [params.q]);

  async function addMissing(option: CookOption) {
    setNotice('');
    try {
      const { recipe } = await chefApi.recipe(option.id);
      const review = pantryReadiness(recipe, await kitchen.pantry(), { servings: recipe.servings, assumeStaples: false });
      setNotice(await addPantryGroceries(recipe.id, review));
      recordEvent('grocery.updated', 'recipe', recipe.id);
    } catch {
      setNotice('The missing items could not be added.');
    }
  }

  return (
    <Page title={title} subtitle={subtitle}>
      <View style={{ gap: 10 }}>
        {lines.map((line, index) => (
          <View key={`${line.role}-${index}`} style={{ alignSelf: line.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '90%', backgroundColor: line.role === 'user' ? colors.accentFill : colors.surface, borderRadius: 16, padding: 12 }}>
            <Text style={{ color: line.role === 'user' ? colors.onAccent : colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>{line.content}</Text>
          </View>
        ))}
      </View>
      {proposal ? <View style={{ gap: 12 }}>
        <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{[proposal.understood.place, proposal.understood.minutes ? formatMinutes(proposal.understood.minutes) : '', proposal.understood.ingredients.join(', ')].filter(Boolean).join(' · ') || 'Checked this recipe'}</Text>
        {proposal.notes.map((note) => <Text key={note} style={{ color: colors.textMuted, lineHeight: 20 }}>{note}</Text>)}
        {proposal.options.map((option) => <View key={option.id} style={{ gap: 6, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22 }}>{option.title}</Text>
          <Text style={{ color: colors.textMuted }}>{[option.cuisine, option.minutes ? formatMinutes(option.minutes) : '', option.author ? `By ${option.author}` : ''].filter(Boolean).join(' · ')}</Text>
          <Text style={{ color: colors.text }}>{option.label}</Text>
          {[...option.missing.map((line) => line.text), ...option.unknown].map((line) => <Text key={line} style={{ color: colors.textMuted, lineHeight: 20 }}>{line}</Text>)}
          <Pressable accessibilityRole="button" onPress={() => router.push(`/home/recipe/${option.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Open recipe</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => addMissing(option)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Add missing to grocery list</Text></Pressable>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Open the recipe to put it on a day. That step is not done from here.</Text>
        </View>)}
        {proposal.longer.length ? <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Longer than the time you asked for</Text> : null}
        {proposal.longer.map((option) => <Pressable key={option.id} accessibilityRole="button" onPress={() => router.push(`/home/recipe/${option.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.text }}>{option.title}{option.minutes ? ` · ${formatMinutes(option.minutes)}` : ''}</Text></Pressable>)}
      </View> : null}
      {notice ? <Text style={{ color: colors.success }}>{notice}</Text> : null}
      <Field label="Message" value={text} onChangeText={(value) => setText(value.slice(0,2000))} placeholder="Cameroonian, 45 minutes, with what I have" suggest="any" fill="word" />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 2 }}><Button label="Send" loading={busy} onPress={() => send()} /></View>
        <View style={{ flex: 1 }}><Button label={hearing ? 'Listening…' : 'Speak'} variant="secondary" disabled={hearing || busy} onPress={speak} /></View>
      </View>
      {/* Live voice is a separate, longer conversation, so it stays folded until the cook opens it. */}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: voiceOpen }} onPress={() => setVoiceOpen((open) => !open)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{voiceOpen ? 'Hide live voice' : 'Talk it through with live voice'}</Text>
      </Pressable>
      {voiceOpen ? <LiveVoiceCoach/> : null}
      {error ? <View style={{gap:10}}><Button label="Retry question" disabled={busy || !lines.length} onPress={() => send([...lines].reverse().find(line => line.role === 'user')?.content, true)} /><Button label="Find published recipes" variant="secondary" onPress={() => router.push(`/explore?q=${encodeURIComponent([...lines].reverse().find(line => line.role === 'user')?.content || '')}&mode=all`)} /><Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium', lineHeight: 20 }}>{error}</Text>{fallback.length ? <View style={{ gap: 6 }}><Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Published recipes that match your question</Text>{fallback.map((recipe) => <Pressable key={recipe.id} accessibilityRole="button" onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>{recipe.title}{recipe.minutes ? ` · ${formatMinutes(recipe.minutes)}` : ''}</Text></Pressable>)}</View> : null}</View> : null}
    </Page>
  );
}

export default function AssistantScreen() {
  const params = useLocalSearchParams<{ voice?: string }>();
  const voice = params.voice === '1';
  return <AssistantChat title={voice ? 'Ask Cuisine by voice' : 'Ask Cuisine'} subtitle={voice ? 'Ask what to cook. The microphone starts after you allow it.' : 'Ask for a dish, a cuisine, a time limit or what to make with your pantry.'} />;
}