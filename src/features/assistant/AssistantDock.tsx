import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SEARCH_IDEAS } from '@/features/home/HomeSearch';
import { DishPhoto } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { Sheet } from '@/kit/Sheet';
import { cookingQuery } from '@/lib/cookingSession';
import { requestJson } from '@/lib/http';
import { cardTime } from '@/lib/time';
import { onAssistantRequest } from '@/features/assistant/openAssistant';
import { chefApi } from '@/lib/chefApi';
import type { Recipe } from '@/lib/chefApi';
import { getApiUrl } from '@/utils/api';
import { useTheme } from '@/theme/ThemeProvider';
import { GREETING, chefLine, isSeriousTalk, seriousLine } from '../../../shared/chef-voice';

type Found = {
  total?: number; recipes?: Recipe[]; alternatives?: Recipe[]; notice?: string; ignored?: string[];
  dishes?: { name: string; countries?: string[]; recipeId?: string }[];
  plan?: { fallback?: { kind?: string; reason?: string; label?: string } };
};
type SpeechListener = {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean;
  start: () => void; stop: () => void; abort?: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};
type Answer = { asked: string; found: Found; foods: string[] };
// One line of the conversation. A chef turn can carry the dishes it found, and a sign-in button when chatting needs an account.
type Turn = { id: number; role: 'user' | 'chef'; text: string; answer?: Answer; signIn?: boolean; retry?: string; searchFor?: string };

// Screens where a floating helper would be in the way: cooking mode, the assistant itself, sign-in, and recording.
const HIDDEN = ['/home/assistant', '/cook', '/chef', '/onboarding', '/studio', '/camera', '/live', '/sign-in', '/sign-up', '/shorts'];
// A question about a pot, a step or a mistake is a conversation. A dish name or a list of foods is a search.
const HELP = /^(?:help me\b|how (?:do|can|should|long|much|hot) (?:i|you|to|does|do)\b|why (?:is|did|does|are|do)\b|can you\b|can i\b|what (?:goes|pairs|else)\b|what (?:can|should|do|does|if) (?:i|you|it)?\b|should i\b|is it (?:ok|safe|normal)\b|my .+ (?:is|are|turned out|came out|keeps?) )/i;

const line = (recipe: Recipe) => [recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ');
const speech = () => (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null);

// The cooking partner that is on every screen: a conversation. A question gets an answer from the AI Chef; a dish or an
// ingredient gets real recipes with the true count. It is warm and a little funny, and serious when safety is the subject.
export function AssistantDock() {
  const pathname = usePathname();
  const router = useRouter();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [thread, setThread] = useState<Turn[]>([]);
  const next = useRef(1);
  const latest = useRef(0);
  const [hearing, setHearing] = useState(false);
  const [heardNote, setHeardNote] = useState('');
  const [aloud, setAloud] = useState(false);
  const aloudRef = useRef(false); aloudRef.current = aloud;
  const recognizer = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const askRef = useRef<(value?: string, spoken?: boolean) => Promise<void>>(async () => undefined);
  const stopListening = () => { try { recognizer.current?.abort?.(); recognizer.current?.stop(); } catch { /* already stopped */ } recognizer.current = null; setHearing(false); };
  const say = (value: string) => {
    const synth = speech();
    if (!synth || !aloudRef.current || !value) return;
    try { synth.cancel(); const voice = new SpeechSynthesisUtterance(value); voice.lang = 'en-US'; voice.rate = 1.02; synth.speak(voice); } catch { /* no voice on this device */ }
  };
  // Voice typing: what the cook says is written into the box and sent. It starts from the tap that asked for it,
  // because a browser only lets the microphone open from a tap.
  const listen = () => {
    if (hearing) { stopListening(); return; }
    setHeardNote('');
    speech()?.cancel();
    const scope = (Platform.OS === 'web' ? window : null) as unknown as { SpeechRecognition?: new () => SpeechListener; webkitSpeechRecognition?: new () => SpeechListener } | null;
    const Ctor = scope?.SpeechRecognition || scope?.webkitSpeechRecognition;
    if (!Ctor) { setHeardNote('This browser cannot hear you. Type what you want to cook instead.'); return; }
    const heard = new Ctor();
    heard.lang = 'en-US'; heard.interimResults = true; heard.maxAlternatives = 1; heard.continuous = false;
    let said = '';
    heard.onresult = (event) => {
      said = Array.from(event.results).map((part) => part[0]?.transcript || '').join(' ').trim();
      if (said) setText(said);
    };
    heard.onerror = (event) => {
      const kind = event?.error || '';
      setHeardNote(kind === 'not-allowed' || kind === 'service-not-allowed' ? 'The microphone is blocked. Allow it in the browser’s site settings, or type instead.' : kind === 'no-speech' ? 'I did not hear anything. Tap the microphone and try again.' : kind === 'network' ? 'Voice typing could not reach the speech service. Check your connection, or type instead.' : kind === 'aborted' ? '' : kind === 'audio-capture' ? 'No microphone was found. Type what you want to cook instead.' : 'The microphone did not catch that. Try again or type.');
    };
    // Someone who talks to the chef is answered out loud. They can turn that off with the button under the box.
    heard.onend = () => { recognizer.current = null; setHearing(false); if (said) { if (speech()) { aloudRef.current = true; setAloud(true); } void askRef.current(said, true); } };
    try { recognizer.current = heard; heard.start(); setHearing(true); } catch { recognizer.current = null; setHeardNote('The microphone could not start. Type what you want to cook instead.'); }
  };
  const listenRef = useRef(listen); listenRef.current = listen;
  useEffect(() => onAssistantRequest((request) => {
    setOpen(true);
    if (typeof request.text === 'string') setText(request.text);
    if (request.listen) listenRef.current();
  }), []);
  useEffect(() => () => { try { recognizer.current?.abort?.(); speech()?.cancel(); } catch { /* gone */ } }, []);
  useEffect(() => { if (!open) { if (hearing) stopListening(); speech()?.cancel(); } }, [open]);
  if (HIDDEN.some((root) => pathname === root || pathname.startsWith(`${root}/`))) return null;

  const go = (href: string) => { setOpen(false); router.push(href as never); };
  const turn = (role: Turn['role'], body: string, extra: Partial<Turn> = {}): Turn => ({ id: next.current++, role, text: body, ...extra });

  const search = async (asked: string): Promise<Answer> => {
    const heard = cookingQuery(asked);
    const foods = heard.required && !heard.dish && !heard.diet && !heard.minutes ? (heard.required as string[]) : [];
    const found = await requestJson<Found>(`${getApiUrl()}/api/catalog/search?${new URLSearchParams({ q: asked, mode: 'all', limit: '4' }).toString()}`, {}, 'Cuisine could not search just now.', 20000);
    return { asked, found, foods };
  };
  const wording = (answer: Answer) => {
    const total = Number(answer.found.total) || 0;
    const refused = answer.found.plan?.fallback?.kind === 'refuse';
    return total > 0 ? chefLine('found', { asked: answer.asked, total }) : refused ? chefLine('refused', { asked: answer.asked }) : chefLine('none', { asked: answer.asked });
  };

  const ask = async (value = text, spoken = false) => {
    const asked = value.trim();
    if (!asked || busy) return;
    const id = ++latest.current;
    const history = [...thread, turn('user', asked)];
    setThread(history); setText(''); setBusy(true); setHeardNote('');
    const reply = (next: Turn) => { if (id === latest.current) { setThread([...history, next]); if (spoken || aloudRef.current) say(next.text); } };
    try {
      let needsAccount = false;
      let chatFailed = false;
      if (HELP.test(asked) || isSeriousTalk(asked) || /\?\s*$/.test(asked)) {
        try {
          const messages = history.slice(-8).map((item) => ({ role: item.role === 'chef' ? 'assistant' : 'user', content: item.text.slice(0, 1900) }));
          const result = await chefApi.assistant(messages);
          if (result.reply?.trim()) { reply(turn('chef', result.reply.trim())); return; }
          chatFailed = true;
        } catch (reason) {
          needsAccount = /sign in/i.test(reason instanceof Error ? reason.message : '');
          chatFailed = !needsAccount;
        }
        // Safety never waits for an account or a search, and never gets a joke.
        if (isSeriousTalk(asked)) { reply(turn('chef', seriousLine(asked), { signIn: needsAccount })); return; }
        // A question about a pot is not a recipe name, so it is not searched as one. The cook can still search it.
        if (needsAccount || chatFailed) { reply(turn('chef', chefLine(needsAccount ? 'sign-in' : 'trouble', { asked }), { signIn: needsAccount, retry: chatFailed ? asked : undefined, searchFor: asked })); return; }
      }
      const answer = await search(asked).catch(() => null);
      if (!answer) { reply(turn('chef', chefLine('trouble', { asked }), { retry: asked })); return; }
      reply(turn('chef', wording(answer), { answer }));
    } finally { if (id === latest.current) setBusy(false); }
  };
  askRef.current = ask;

  const row = (recipe: Recipe) => <Pressable key={recipe.id} accessibilityRole="link" accessibilityLabel={`${recipe.title}. ${line(recipe)}`} onPress={() => go(`/home/recipe/${recipe.id}`)} style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceSoft : 'transparent' }]}>
    <DishPhoto recipe={recipe} style={{ width: 64, height: 64, borderRadius: 14 }} />
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15, lineHeight: 20 }}>{recipe.title}</Text>
      <Text numberOfLines={1} style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{line(recipe)}</Text>
    </View>
  </Pressable>;
  const action = (label: string, onPress: () => void, primary = false) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.action, primary ? { backgroundColor: colors.accentFill } : { borderWidth: 1, borderColor: colors.line }]}><Text style={{ color: primary ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{label}</Text></Pressable>;
  const muted = { color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 } as const;

  // The dishes and buttons that belong to a chef message.
  const details = (item: Turn) => {
    const answer = item.answer;
    if (!answer) return null;
    const total = Number(answer.found.total) || 0;
    const shown = (answer.found.recipes || []).slice(0, 4);
    const near = (answer.found.alternatives || []).slice(0, 4);
    const named = (answer.found.dishes || []).filter((dish) => dish.name).slice(0, 3);
    const refused = answer.found.plan?.fallback?.kind === 'refuse';
    const explore = `/explore?q=${encodeURIComponent(answer.asked)}&mode=all`;
    return <View style={{ gap: 8, marginTop: 8 }}>
      {total > 0 ? <>
        {answer.found.notice ? <Text style={muted}>{answer.found.notice}</Text> : null}
        {answer.found.ignored?.length ? <Text style={muted}>Cuisine cannot check {answer.found.ignored.map((word) => `“${word}”`).join(', ')} against a recipe, so it was not applied.</Text> : null}
        {shown.map(row)}
        {action(`See all ${total.toLocaleString()}`, () => go(explore), true)}
        {answer.foods.length ? action(`Check what I can cook with ${answer.foods.slice(0, 3).join(', ')}`, () => go(`/home/ingredients-discovery?ingredients=${encodeURIComponent(answer.foods.join(','))}`)) : null}
      </> : refused ? action('Browse every dish', () => go('/explore?mode=all'), true) : <>
        <Text style={muted}>{answer.found.notice || 'Nothing was dropped quietly to fill a list.'}</Text>
        {near.length ? <Text style={[muted, { fontFamily: 'Figtree_600SemiBold', fontSize: 13 }]}>Closest written recipes</Text> : null}
        {near.map(row)}
        {!near.length && named.length ? <Text style={muted}>Known dishes with this name, not written up here yet: {named.map((dish) => dish.name).join(', ')}.</Text> : null}
        {action('Write this recipe (AI-assisted)', () => go(explore), true)}
        <Text style={[muted, { fontSize: 13, lineHeight: 18 }]}>A written recipe is labelled AI-assisted and not kitchen-tested.</Text>
        {action('Browse every dish', () => go('/explore?mode=all'))}
      </>}
    </View>;
  };

  const bubble = (item: Turn) => item.role === 'user'
    ? <View key={item.id} style={[styles.bubble, styles.mine, { backgroundColor: colors.accentFill }]}><Text selectable style={{ color: colors.onAccent, fontFamily: 'Figtree_600SemiBold', fontSize: 15, lineHeight: 21 }}>{item.text}</Text></View>
    : <View key={item.id} style={[styles.bubble, styles.theirs, { backgroundColor: colors.surfaceSoft }]}>
      <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 12, marginBottom: 2 }}>AI Chef</Text>
      <Text selectable style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 15, lineHeight: 22 }}>{item.text}</Text>
      {details(item)}
      {item.signIn ? <View style={{ marginTop: 8 }}>{action('Sign in to chat', () => go('/sign-in'), true)}</View> : null}
      {item.retry ? <View style={{ marginTop: 8 }}>{action('Try again', () => { void ask(item.retry); })}</View> : null}
      {item.searchFor ? <View style={{ marginTop: 8 }}>{action(`Search recipes for “${item.searchFor.slice(0, 40)}”`, () => go(`/explore?q=${encodeURIComponent(item.searchFor || '')}&mode=all`))}</View> : null}
    </View>;

  const synth = speech();
  const footer = <>
    {hearing ? <Text accessibilityLiveRegion="polite" style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{chefLine('listening', { asked: String(thread.length) })}</Text> : null}
    {heardNote && !hearing ? <Text accessibilityLiveRegion="polite" style={[muted, { fontFamily: 'Figtree_500Medium' }]}>{heardNote}</Text> : null}
    <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <TextInput value={text} onChangeText={setText} onSubmitEditing={() => { void ask(); }} autoFocus={Platform.OS === 'web'} placeholder="Ask me anything about cooking" placeholderTextColor={colors.textMuted} accessibilityLabel="Ask Cuisine" returnKeyType="send" maxLength={500} style={[styles.input, { color: colors.text, outlineStyle: 'none' } as object]} />
      <Pressable accessibilityRole="button" accessibilityLabel={hearing ? 'Stop listening' : 'Talk to Cuisine'} accessibilityState={{ selected: hearing }} onPress={listen} style={[styles.round, { backgroundColor: hearing ? colors.accentFill : colors.accentSoft }]}><Icon name="mic" size={18} color={hearing ? colors.onAccent : colors.accent} /></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => { void ask(); }} style={[styles.round, { backgroundColor: colors.accentFill }]}><Icon name="arrowRight" size={18} color={colors.onAccent} /></Pressable>
    </View>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 }}>
      {synth ? <Pressable accessibilityRole="switch" accessibilityState={{ checked: aloud }} accessibilityLabel="Chef reads replies aloud" onPress={() => { if (aloud) synth.cancel(); setAloud(!aloud); }} hitSlop={8}><Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{aloud ? 'Chef is reading replies aloud · turn off' : 'Read replies aloud'}</Text></Pressable> : <View />}
      {thread.length ? <Pressable accessibilityRole="button" accessibilityLabel="Start a new chat" onPress={() => { speech()?.cancel(); setThread([]); setHeardNote(''); }} hitSlop={8}><Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>New chat</Text></Pressable> : null}
    </View>
  </>;

  return <>
    <Sheet visible={open} onClose={() => setOpen(false)} title="AI Chef" placement="side" footer={footer} scrollKey={thread.length * 2 + (busy ? 1 : 0)}>
      <View style={{ gap: 10 }}>
        <View style={[styles.bubble, styles.theirs, { backgroundColor: colors.surfaceSoft }]}>
          <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 12, marginBottom: 2 }}>AI Chef</Text>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 15, lineHeight: 22 }}>{GREETING}</Text>
        </View>
        {thread.length === 0 ? <View style={{ gap: 4 }}>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Try one</Text>
          {SEARCH_IDEAS.map((item) => <Pressable key={item.name} accessibilityRole="button" accessibilityLabel={item.name} onPress={() => { void ask(item.name); }} style={({ pressed }) => [styles.idea, { backgroundColor: pressed ? colors.surfaceSoft : 'transparent' }]}><Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{item.name}</Text><Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 12 }}>{item.detail}</Text></Pressable>)}
        </View> : null}
        <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>{thread.map(bubble)}</View>
        {busy ? <Text accessibilityLiveRegion="polite" style={[muted, { fontFamily: 'Figtree_500Medium' }]}>Chef is thinking…</Text> : null}
      </View>
    </Sheet>
  </>;
}

const styles = StyleSheet.create({
  box: { minHeight: 56, borderRadius: 999, borderWidth: 1, paddingLeft: 18, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 6 },
  input: { flex: 1, minHeight: 48, fontFamily: 'Figtree_500Medium', fontSize: 16, minWidth: 0 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 6, borderRadius: 16 },
  action: { minHeight: 48, borderRadius: 999, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  idea: { paddingVertical: 10, paddingHorizontal: 8, borderRadius: 12 },
  bubble: { borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, maxWidth: '92%' },
  mine: { alignSelf: 'flex-end', borderBottomRightRadius: 6 },
  theirs: { alignSelf: 'flex-start', borderTopLeftRadius: 6 },
});
