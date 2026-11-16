import { useLocalSearchParams, useRouter } from 'expo-router';
import { formatMinutes } from '@/lib/time';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LiveVoiceCoach } from '@/features/voice/LiveVoiceCoach';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { kitchen, PantryItem } from '@/lib/kitchen';
import { chefMemory } from '@/lib/chefMemory';
import { addPantryGroceries } from '@/lib/pantryGroceries';
import { requestJson } from '@/lib/http';
import { searchPublishedCatalog } from '@/lib/catalog';
import { mealsForRequest, parseSearchIntent } from '../../../shared/catalog-search';
import { recipes as writtenRecipes } from '../../../backend/data.js';
import type { Recipe } from '@/lib/chefApi';
import { getApiUrl } from '@/utils/api';
import { pantryReadiness } from '../../../shared/pantry-match';
import { recordEvent } from '@/lib/events';
import { Page } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { Waveform } from '@/kit/Waveform';
import { useTheme } from '@/theme/ThemeProvider';

type Line = { role: 'user' | 'assistant'; content: string };
type CookOption = { id: string; title: string; cuisine: string; minutes: number | null; author: string; label: string; why?: string[]; missing: { name: string; text: string }[]; unknown: string[] };
type CookProposal = { understood: { store?: boolean; signals?: { cooked: number; saved: number; dismissed: number }; place: string; region?: string; meal?: string; gearMissing?: string[]; diets?: string[]; minutes: number | null; ingredients: string[]; pantryItems?: number; stale?: string[] }; notes: string[]; options: CookOption[]; longer: CookOption[] };
type Heard = {
  lang: string;
  start: () => void;
  onresult: ((event: { results: { 0?: { 0?: { transcript?: string } } } }) => void) | null;
  onerror: (() => void) | null;
};

export function AssistantChat({ title, subtitle, voice = false }: { title: string; subtitle: string; voice?: boolean }) {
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
  // My Kitchen is read only when the cook allows it, and a country is only a saved hint for "local" requests. Both stay on this device.
  const [useKitchen, setUseKitchen] = useState(true);
  const [country, setCountry] = useState('');
  const [prefsOpen, setPrefsOpen] = useState(false);
  // Where the cook is asking from. It starts from the page and the cook can change it.
  type Place = 'discover' | 'kitchen' | 'cooking';
  const [place, setPlace] = useState<Place | null>(null);
  const [memoryOn, setMemoryOn] = useState(false);
  const [remembered, setRemembered] = useState({ cooked: 0, dismissed: 0 });
  // "Not for me" in this visit. It is only remembered after the cook opts in.
  const [hidden, setHidden] = useState<string[]>([]);
  const [cooking, setCooking] = useState<{ recipeId: string; title: string } | null>(null);
  const asked = useRef(false);
  const sending = useRef(false);
  const params = useLocalSearchParams<{ q?: string; recipe?: string; voice?: string }>();
  const router = useRouter();


  useEffect(() => {
    AsyncStorage.multiGet(['cuisine.chefUseKitchen', 'cuisine.chefCountry']).then((rows) => {
      if (rows[0]?.[1] === 'off') setUseKitchen(false);
      if (rows[1]?.[1]) setCountry(rows[1][1] as string);
    }).catch(() => undefined);
  }, []);
  const refreshMemory = () => chefMemory.read().then((memory) => { setMemoryOn(memory.on); setRemembered({ cooked: memory.cooked.length, dismissed: memory.dismissed.length }); });
  useEffect(() => { void refreshMemory(); kitchen.cook().then((session) => setCooking(session?.recipeId ? { recipeId: session.recipeId, title: session.title || 'your recipe' } : null)).catch(() => undefined); }, []);
  const context: Place = place ?? (params.recipe ? 'cooking' : useKitchen ? 'kitchen' : 'discover');
  const changeMemory = async (value: boolean) => { await chefMemory.setOn(value); await refreshMemory(); };
  const forgetMemory = async () => { await chefMemory.forget(); setHidden([]); await refreshMemory(); setNotice('Chef has forgotten your cooks and your “not for me” choices. Your saved recipes are untouched.'); };
  async function notForMe(option: CookOption) {
    setHidden((list) => [...list, option.id]);
    const kept = await chefMemory.dismiss(option.id);
    await refreshMemory();
    setNotice(kept ? `${option.title} will be left out of future ideas. You can clear that under What Chef can use.` : `${option.title} is hidden for this visit. Turn on “Remember what I cook” to keep that.`);
  }
  const changeKitchen = (value: boolean) => { setUseKitchen(value); AsyncStorage.setItem('cuisine.chefUseKitchen', value ? 'on' : 'off').catch(() => undefined); };
  const changeCountry = (value: string) => { const next = value.slice(0, 60); setCountry(next); AsyncStorage.setItem('cuisine.chefCountry', next).catch(() => undefined); };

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
      // Discover asks for ideas without reading My Kitchen. Allergies and diets are always sent so an unsafe dish is left out.
      const pantry = useKitchen && context !== 'discover' ? await kitchen.pantry() : [];
      const life = await kitchen.life().catch(() => null);
      const memory = await chefMemory.signals();
      const dismissed = [...(memory?.dismissed || []), ...hidden];
      const signals = memory || dismissed.length ? { cooked: memory?.cooked || [], saved: memory?.saved || [], dismissed } : undefined;
      const planned = await requestJson<{ kind: string; proposal?: CookProposal }>(`${getApiUrl()}/api/agent/cook`, { method: 'POST', body: JSON.stringify({ message: content, recipeId: params.recipe || '', country: country.trim(), life, signals, pantry: pantry.map((item: PantryItem) => ({ name: item.name, amount: item.amount, unit: item.unit, uncertain: item.uncertain, updatedAt: item.updatedAt, purchased: item.purchased })) }) }, 'Could not plan that.', 12000).catch(() => ({ kind: 'chat', proposal: undefined }));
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
      const needsAccount = /sign in/i.test(message);
      const askedMeal = parseSearchIntent({ q: content }).meal || '';
      setError(needsAccount
        ? askedMeal
          ? `A conversation with the AI Chef needs an account. Sign in to continue this question. These published ${askedMeal} recipes are open without an account.`
          : 'A conversation with the AI Chef needs an account. Sign in to continue this question. The question stays on this screen.'
        : 'Cuisine could not answer right now. Your question is saved above. Retry, or open a published recipe below.');
      if (askedMeal) {
        const meals = mealsForRequest(writtenRecipes, content);
        setFallback((meals.recipes || []).filter((recipe: Recipe) => recipe.source !== 'historical' && (recipe.steps || []).length > 0).slice(0, 3));
      } else if (!needsAccount) {
        searchPublishedCatalog({ q: content } as never, 0).then((found) => setFallback((found.recipes || []).filter((recipe: Recipe) => recipe.source !== 'historical' && (recipe.steps || []).length > 0).slice(0, 3))).catch(() => setFallback([]));
      }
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

  const suggestions = [
    { label: 'Find me dinner', ask: 'Find me dinner' },
    { label: 'Help me cook', ask: 'Help me cook with what I have' },
    { label: 'What can I make?', ask: 'What can I make with what I have?' },
  ];
  const quiet = lines.length > 0;
  return (
    <Page title={title} subtitle={subtitle} bare>
      <View style={{ alignItems: 'center', gap: 14, paddingTop: quiet ? 4 : 20 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={hearing ? 'Listening' : 'Start microphone'} accessibilityState={{ busy: hearing }} onPress={speak} style={{ width: quiet ? 72 : 132, height: quiet ? 72 : 132, borderRadius: 999, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center', borderWidth: 6, borderColor: hearing ? colors.lime : colors.accentSoft }}>
          <View style={{ width: quiet ? 28 : 36, height: quiet ? 28 : 36, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="mic" size={quiet ? 26 : 34} color={colors.onAccent} />
          </View>
        </Pressable>
        <Waveform active={hearing} color={colors.accentFill} />
        <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 15 }}>{hearing ? 'Listening…' : busy ? 'Thinking…' : 'Tap the microphone, or type below.'}</Text>
      </View>
      <View style={{ alignItems: 'center', gap: 8, paddingTop: 0 }}>
        <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: quiet ? 22 : 32, lineHeight: quiet ? 28 : 38, textAlign: 'center' }}>{quiet ? 'Cuisine Assistant' : 'What can I help you cook?'}</Text>
        {quiet ? null : <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 22, textAlign: 'center', maxWidth: 420 }}>{voice ? 'Tap the microphone and allow it, or type instead.' : 'Ask anything about ingredients, recipes, or cooking.'}</Text>}
      </View>
      {quiet ? null : <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        {suggestions.map((item) => <Pressable key={item.label} accessibilityRole="button" accessibilityLabel={item.label} onPress={() => send(item.ask)} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.accentSoft }}><Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{item.label}</Text></Pressable>)}
      </View>}
      <View accessibilityRole="radiogroup" accessibilityLabel="Where you are asking from" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        {([['discover', 'Discover'], ['kitchen', 'My Kitchen'], ['cooking', 'Cooking']] as const).map(([id, label]) => <Pressable key={id} accessibilityRole="radio" aria-checked={context === id} accessibilityState={{ checked: context === id }} accessibilityLabel={`${label}${context === id ? ', selected' : ''}`} onPress={() => { if (id === 'cooking' && cooking && !params.recipe) { router.push(`/cook/${cooking.recipeId}?handsfree=1` as never); return; } setPlace(id); if (id === 'kitchen' && !useKitchen) changeKitchen(true); }} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center', borderWidth: 1, borderColor: context === id ? colors.accentFill : colors.line, backgroundColor: context === id ? colors.accentSoft : colors.surface }}><Text style={{ color: context === id ? colors.accent : colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{id === 'cooking' && cooking && !params.recipe ? `Cooking: resume ${cooking.title}` : label}</Text></Pressable>)}
      </View>
      <Text style={{ color: colors.textMuted, textAlign: 'center', lineHeight: 20 }}>{context === 'discover' ? 'Ideas from published recipes. Your pantry is not read.' : context === 'kitchen' ? (useKitchen ? 'Uses your saved pantry to say what you have and what is missing. Old items are flagged.' : 'My Kitchen is off, so only what you say is used.') : params.recipe ? 'Asking about the recipe you opened. Start hands-free cooking from any dish below.' : 'Open a recipe and choose Cook Hands-Free with AI Chef. Nothing listens until you start it.'}</Text>
      <View style={{ gap: 10 }}>
        {lines.map((line, index) => (
          <View key={`${line.role}-${index}`} style={{ alignSelf: line.role === 'user' ? 'flex-end' : 'stretch', maxWidth: line.role === 'user' ? '85%' : '100%', backgroundColor: line.role === 'user' ? colors.accentSoft : colors.wash, borderRadius: 22, padding: line.role === 'user' ? 14 : 18, gap: 8 }}>
            {line.role === 'user' ? null : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.lime }} /><Text style={{ color: colors.washMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 12, letterSpacing: 1 }}>AI CHEF</Text></View>}
            <Text style={{ color: line.role === 'user' ? colors.text : colors.washInk, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 23 }}>{line.content}</Text>
          </View>
        ))}
      </View>
      {proposal ? <View style={{ gap: 12 }}>
        <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{[proposal.understood.place, proposal.understood.region, proposal.understood.meal, proposal.understood.minutes ? formatMinutes(proposal.understood.minutes) : '', ...(proposal.understood.gearMissing || []).map((gear) => `no ${gear}`), ...(proposal.understood.diets || []), proposal.understood.ingredients.join(', ')].filter(Boolean).join(' · ') || 'Checked this recipe'}</Text>
        {proposal.notes.map((note) => <Text key={note} style={{ color: colors.textMuted, lineHeight: 20 }}>{note}</Text>)}
        {proposal.understood.signals ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Chef weighed what you chose to share: {proposal.understood.signals.cooked} cooked, {proposal.understood.signals.saved} saved, {proposal.understood.signals.dismissed} marked not for me. They only change the order.</Text> : null}
        {proposal.understood.store ? <View style={{ gap: 6 }}>
          <Pressable accessibilityRole="button" onPress={() => router.push('/cookbook/shopping' as never)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Open the grocery list</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push('/profile/pantry' as never)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Scan a receipt or groceries, then review before saving</Text></Pressable>
        </View> : null}
        {proposal.options.filter((option) => !hidden.includes(option.id)).map((option) => <View key={option.id} style={{ gap: 6, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 22 }}>{option.title}</Text>
          <Text style={{ color: colors.textMuted }}>{[option.cuisine, option.minutes ? formatMinutes(option.minutes) : '', option.author ? `By ${option.author}` : ''].filter(Boolean).join(' · ')}</Text>
          <Text style={{ color: colors.text }}>{option.label}</Text>
          {option.why?.length ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Why this dish: {option.why.join('; ')}.</Text> : null}
          {[...option.missing.map((line) => line.text), ...option.unknown].map((line) => <Text key={line} style={{ color: colors.textMuted, lineHeight: 20 }}>{line}</Text>)}
          <Pressable accessibilityRole="button" accessibilityLabel={`Cook ${option.title} hands-free with AI Chef`} onPress={() => router.push(`/cook/${option.id}?handsfree=1`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Cook hands-free with AI Chef</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.push(`/home/recipe/${option.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Open recipe</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => addMissing(option)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>Add missing to grocery list</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Not for me: ${option.title}`} onPress={() => { void notForMe(option); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>Not for me</Text></Pressable>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Open the recipe to put it on a day. That step is not done from here.</Text>
        </View>)}
        {proposal.longer.length ? <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Longer than the time you asked for</Text> : null}
        {proposal.longer.map((option) => <Pressable key={option.id} accessibilityRole="button" onPress={() => router.push(`/home/recipe/${option.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.text }}>{option.title}{option.minutes ? ` · ${formatMinutes(option.minutes)}` : ''}</Text></Pressable>)}
      </View> : null}
      {notice ? <Text style={{ color: colors.success }}>{notice}</Text> : null}
      <View style={{ gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: prefsOpen }} onPress={() => setPrefsOpen((open) => !open)} style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{prefsOpen ? 'Hide what Chef can use' : `What Chef can use: ${useKitchen ? 'My Kitchen' : 'only what you say'}${country.trim() ? `, ${country.trim()}` : ''}`}</Text>
        </Pressable>
        {prefsOpen ? <View style={{ gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
          <Pressable accessibilityRole="switch" aria-checked={useKitchen} accessibilityState={{ checked: useKitchen }} accessibilityLabel="Use My Kitchen" onPress={() => changeKitchen(!useKitchen)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 44, height: 26, borderRadius: 13, backgroundColor: useKitchen ? colors.accentFill : colors.line, justifyContent: 'center', paddingHorizontal: 3 }}><View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: colors.surface, alignSelf: useKitchen ? 'flex-end' : 'flex-start' }} /></View>
            <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Use My Kitchen</Text>
          </Pressable>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{useKitchen ? 'Your saved pantry is sent with each question so Chef can say what you have and what is missing. It is not stored by the assistant. Items not updated in two weeks are flagged, because saved is not the same as in the fridge.' : 'Chef only uses the foods you name in the question.'}</Text>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Country or region (optional)</Text>
          <TextInput accessibilityLabel="Country or region" value={country} onChangeText={changeCountry} placeholder="For example Cameroon" placeholderTextColor={colors.textMuted} style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, color: colors.text }} />
          <Pressable accessibilityRole="switch" aria-checked={memoryOn} accessibilityState={{ checked: memoryOn }} accessibilityLabel="Remember what I cook" onPress={() => { void changeMemory(!memoryOn); }} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 44, height: 26, borderRadius: 13, backgroundColor: memoryOn ? colors.accentFill : colors.line, justifyContent: 'center', paddingHorizontal: 3 }}><View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: colors.surface, alignSelf: memoryOn ? 'flex-end' : 'flex-start' }} /></View>
            <Text style={{ flex: 1, color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Remember what I cook</Text>
          </Pressable>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{memoryOn ? `On. Chef keeps ${remembered.cooked} finished cooks and ${remembered.dismissed} “not for me” choices on this device, and uses your saved recipes, only to order ideas. A recipe you cooked this week is listed after fresher ones.` : 'Off. Nothing you cook, save or skip is used to shape ideas. Turn it on if you want fewer repeats and more of the cuisines you cook.'}</Text>
          {memoryOn ? <Pressable accessibilityRole="button" onPress={() => { void forgetMemory(); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.error, fontFamily: 'Figtree_700Bold' }}>Forget what Chef remembers</Text></Pressable> : null}
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Allergies and diets saved in your profile are sent with each question so a dish that conflicts is left out. They are not stored by the assistant.</Text>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Used only when you ask for local food, like “a local dinner”. It never decides what you want to eat, and Cuisine never reads your device location. It stays on this device.</Text>
        </View> : null}
      </View>
      <View style={{ minHeight: 60, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, paddingLeft: 18, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <TextInput accessibilityLabel="Type a cooking question" value={text} onChangeText={(value) => setText(value.slice(0, 2000))} onSubmitEditing={() => send()} placeholder="Type instead..." placeholderTextColor={colors.textMuted} style={{ flex: 1, minHeight: 48, color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 16, outlineStyle: 'none' } as object} />
        <Pressable accessibilityRole="button" accessibilityLabel={hearing ? 'Listening' : 'Speak instead'} onPress={speak} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="mic" size={20} color={colors.textMuted} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => send()} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentFill }}><Icon name="sparkle" size={20} color={colors.lime} /></Pressable>
      </View>
      {/* Live voice is a separate, longer conversation, so it stays folded until the cook opens it. */}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: voiceOpen }} onPress={() => setVoiceOpen((open) => !open)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{voiceOpen ? 'Hide live voice' : 'Talk it through with live voice'}</Text>
      </Pressable>
      {voiceOpen ? <LiveVoiceCoach/> : null}
      {error ? <View style={{gap:10}}><Button label="Sign in and continue" onPress={() => router.push({ pathname: '/sign-in', params: { returnTo: `/home/assistant?q=${encodeURIComponent([...lines].reverse().find((line) => line.role === 'user')?.content || '')}` } })} /><Button label="Retry question" disabled={busy || !lines.length} onPress={() => send([...lines].reverse().find(line => line.role === 'user')?.content, true)} /><Button label="Find published recipes" variant="secondary" onPress={() => router.push(`/explore?q=${encodeURIComponent([...lines].reverse().find(line => line.role === 'user')?.content || '')}&mode=all`)} /><Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium', lineHeight: 20 }}>{error}</Text>{fallback.length ? <View style={{ gap: 6 }}><Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{parseSearchIntent({ q: [...lines].reverse().find((line) => line.role === 'user')?.content || '' }).meal ? 'Published meals you can open now' : 'Published recipes that match your question'}</Text>{fallback.map((recipe) => <Pressable key={recipe.id} accessibilityRole="button" onPress={() => router.push(`/home/recipe/${recipe.id}`)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>{recipe.title}{recipe.minutes ? ` · ${formatMinutes(recipe.minutes)}` : ''}</Text></Pressable>)}</View> : null}</View> : null}
    </Page>
  );
}

export default function AssistantScreen() {
  const params = useLocalSearchParams<{ voice?: string }>();
  const voice = params.voice === '1';
  return <AssistantChat voice={voice} title={voice ? 'Ask Cuisine by voice' : 'Ask Cuisine'} subtitle={voice ? 'Tap Start microphone and allow it. Say a dish, a time, or what you have.' : 'Ask for a dish, a cuisine, a time limit or what to make with your pantry.'} />;
}