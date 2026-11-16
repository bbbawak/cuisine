import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SEARCH_IDEAS } from '@/features/home/HomeSearch';
import { DishPhoto } from '@/features/menu/ui';
import { Icon } from '@/kit/Icon';
import { Sheet } from '@/kit/Sheet';
import { cookingQuery } from '@/lib/cookingSession';
import { requestJson } from '@/lib/http';
import { cardTime } from '@/lib/time';
import { onAssistantRequest } from '@/features/assistant/openAssistant';
import type { Recipe } from '@/lib/chefApi';
import { getApiUrl } from '@/utils/api';
import { useTheme } from '@/theme/ThemeProvider';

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

// Screens where a floating helper would be in the way: cooking mode, the assistant itself, sign-in, and recording.
const HIDDEN = ['/home/assistant', '/cook', '/chef', '/onboarding', '/studio', '/camera', '/live', '/sign-in', '/sign-up', '/shorts'];
const HELP = /^(?:help me\b|how (?:do|can|should) i\b|why (?:is|did|does)\b|can you\b|what (?:can|should|do) i\b|my .+ (?:is|turned out) (?:too|not)\b)/i;

const line = (recipe: Recipe) => [recipe.cuisine, cardTime(recipe)].filter(Boolean).join(' · ');

// The cooking partner that is on every screen. It reads one sentence, shows real dishes with the true count, and never
// ends on "no results": when nothing fits it names what is closest and offers to write the dish, labelled as AI-assisted.
export function AssistantDock() {
  const pathname = usePathname();
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const latest = useRef(0);
  const [hearing, setHearing] = useState(false);
  const [heardNote, setHeardNote] = useState('');
  const recognizer = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const askRef = useRef<(value?: string) => Promise<void>>(async () => undefined);
  const stopListening = () => { try { recognizer.current?.abort?.(); recognizer.current?.stop(); } catch { /* already stopped */ } recognizer.current = null; setHearing(false); };
  // Voice typing: what the cook says is written into the box and searched. It starts from the tap that asked for it,
  // because a browser only lets the microphone open from a tap.
  const listen = () => {
    if (hearing) { stopListening(); return; }
    setHeardNote('');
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
    heard.onend = () => { recognizer.current = null; setHearing(false); if (said) void askRef.current(said); };
    try { recognizer.current = heard; heard.start(); setHearing(true); } catch { recognizer.current = null; setHeardNote('The microphone could not start. Type what you want to cook instead.'); }
  };
  const listenRef = useRef(listen); listenRef.current = listen;
  useEffect(() => onAssistantRequest((request) => {
    setOpen(true);
    if (typeof request.text === 'string') setText(request.text);
    setAnswer(null); setError('');
    if (request.listen) listenRef.current();
  }), []);
  useEffect(() => () => { try { recognizer.current?.abort?.(); } catch { /* gone */ } }, []);
  useEffect(() => { if (!open && hearing) stopListening(); }, [open]);
  if (HIDDEN.some((root) => pathname === root || pathname.startsWith(`${root}/`))) return null;

  const go = (href: string) => { setOpen(false); router.push(href as never); };
  const ask = async (value = text) => {
    const asked = value.trim();
    if (!asked || busy) return;
    if (HELP.test(asked)) { go(`/home/assistant?q=${encodeURIComponent(asked)}`); return; }
    const id = ++latest.current;
    setBusy(true); setError(''); setAnswer(null); setHeardNote('');
    try {
      const heard = cookingQuery(asked);
      const foods = heard.required && !heard.dish && !heard.diet && !heard.minutes ? (heard.required as string[]) : [];
      const found = await requestJson<Found>(`${getApiUrl()}/api/catalog/search?${new URLSearchParams({ q: asked, mode: 'all', limit: '4' }).toString()}`, {}, 'Cuisine could not search just now.', 20000);
      if (id === latest.current) setAnswer({ asked, found, foods });
    } catch {
      if (id === latest.current) setError('Cuisine could not search just now. Check your connection and try again.');
    } finally { if (id === latest.current) setBusy(false); }
  };

  askRef.current = ask;
  const total = Number(answer?.found.total) || 0;
  const shown = (answer?.found.recipes || []).slice(0, 4);
  const near = (answer?.found.alternatives || []).slice(0, 4);
  const named = (answer?.found.dishes || []).filter((dish) => dish.name).slice(0, 3);
  const refused = answer?.found.plan?.fallback?.kind === 'refuse';
  const explore = answer ? `/explore?q=${encodeURIComponent(answer.asked)}&mode=all` : '/explore?mode=all';

  const row = (recipe: Recipe) => <Pressable key={recipe.id} accessibilityRole="link" accessibilityLabel={`${recipe.title}. ${line(recipe)}`} onPress={() => go(`/home/recipe/${recipe.id}`)} style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surfaceSoft : 'transparent' }]}>
    <DishPhoto recipe={recipe} style={{ width: 64, height: 64, borderRadius: 14 }} />
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={2} style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15, lineHeight: 20 }}>{recipe.title}</Text>
      <Text numberOfLines={1} style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{line(recipe)}</Text>
    </View>
  </Pressable>;
  const action = (label: string, onPress: () => void, primary = false) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.action, primary ? { backgroundColor: colors.accentFill } : { borderWidth: 1, borderColor: colors.line }]}><Text style={{ color: primary ? colors.onAccent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{label}</Text></Pressable>;

  return <>
    <Sheet visible={open} onClose={() => setOpen(false)} title="Ask Cuisine" placement="side">
      <View style={{ gap: 14 }}>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>Say what you want to cook, what you have, or what went wrong.</Text>
        <View style={[styles.box, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          <TextInput value={text} onChangeText={setText} onSubmitEditing={() => { void ask(); }} autoFocus={Platform.OS === 'web'} placeholder="Pepper soup with goat" placeholderTextColor={colors.textMuted} accessibilityLabel="Ask Cuisine" returnKeyType="search" maxLength={160} style={[styles.input, { color: colors.text, outlineStyle: 'none' } as object]} />
          <Pressable accessibilityRole="button" accessibilityLabel={hearing ? 'Stop listening' : 'Talk to Cuisine'} accessibilityState={{ selected: hearing }} onPress={listen} style={[styles.round, { backgroundColor: hearing ? colors.accentFill : colors.accentSoft }]}><Icon name="mic" size={18} color={hearing ? colors.onAccent : colors.accent} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Send" onPress={() => { void ask(); }} style={[styles.round, { backgroundColor: colors.accentFill }]}><Icon name="arrowRight" size={18} color={colors.onAccent} /></Pressable>
        </View>
        {hearing ? <Text accessibilityLiveRegion="polite" style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>Listening… say a dish, a time, or what you have.</Text> : null}
        {heardNote && !hearing ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 14, lineHeight: 20 }}>{heardNote}</Text> : null}
        {busy ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 14 }}>Looking through the kitchen…</Text> : null}
        {error ? <View style={{ gap: 8 }}><Text accessibilityLiveRegion="polite" style={{ color: colors.error, fontFamily: 'Figtree_500Medium', fontSize: 14 }}>{error}</Text>{action('Try again', () => { void ask(); })}</View> : null}
        {!answer && !busy && !error ? <View style={{ gap: 4 }}>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Try one</Text>
          {SEARCH_IDEAS.map((item) => <Pressable key={item.name} accessibilityRole="button" accessibilityLabel={item.name} onPress={() => { setText(item.name); void ask(item.name); }} style={({ pressed }) => [styles.idea, { backgroundColor: pressed ? colors.surfaceSoft : 'transparent' }]}><Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15 }}>{item.name}</Text><Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 12 }}>{item.detail}</Text></Pressable>)}
        </View> : null}
        {answer && !busy ? <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
          {total > 0 ? <>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 17 }}>{total.toLocaleString()} {total === 1 ? 'dish fits' : 'dishes fit'} “{answer.asked}”</Text>
            {answer.found.notice ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>{answer.found.notice}</Text> : null}
            {answer.found.ignored?.length ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>Cuisine cannot check {answer.found.ignored.map((word) => `“${word}”`).join(', ')} against a recipe, so it was not applied.</Text> : null}
            {shown.map(row)}
            {action(`See all ${total.toLocaleString()}`, () => go(explore), true)}
            {answer.foods.length ? action(`Check what I can cook with ${answer.foods.slice(0, 3).join(', ')}`, () => go(`/home/ingredients-discovery?ingredients=${encodeURIComponent(answer.foods.join(','))}`)) : null}
          </> : refused ? <>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 17 }}>I could not read that as food.</Text>
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>Try a dish, a country, an ingredient, or how much time you have. For example “dinner in 20 minutes” or “food from Ghana”.</Text>
            {action('Browse every dish', () => go('/explore?mode=all'), true)}
          </> : <>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 17 }}>No written recipe fits “{answer.asked}” exactly.</Text>
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>{answer.found.notice || 'Nothing was dropped quietly to fill a list.'}</Text>
            {near.length ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Closest written recipes</Text> : null}
            {near.map(row)}
            {!near.length && named.length ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>Known dishes with this name, not written up here yet: {named.map((dish) => dish.name).join(', ')}.</Text> : null}
            {action('Write this recipe (AI-assisted)', () => go(explore), true)}
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 }}>A written recipe is labelled AI-assisted and not kitchen-tested.</Text>
            {action('Talk it through with Cuisine', () => go(`/home/assistant?q=${encodeURIComponent(answer.asked)}`))}
            {action('Browse every dish', () => go('/explore?mode=all'))}
          </>}
        </View> : null}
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
});
