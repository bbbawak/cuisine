import { shouldWriteGeneratedDish } from '../../../shared/generate-dish';
import { Photo } from '@/kit/Photo';
import { resolvePublicRecipe, type ResolutionChoice } from '@/lib/resolveRecipe';
import { formatMinutes } from '@/lib/time';
import { countryOf } from '../../../shared/cuisine';
import { matchCountry } from '../../../shared/world';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useRecipePhoto } from '@/features/menu/useRecipePhoto';
import { Icon } from '@/kit/Icon';
import { Rise } from '@/kit/Motion';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { useTheme } from '@/theme/ThemeProvider';

type Draft = {
  id: string;
  title: string;
  privacy?: string;
  aiAssisted?: boolean;
  source?: string;
  servings?: number;
  minutes?: number;
  prepMinutes?: number;
  cookMinutes?: number;
  waitMinutes?: number;
  difficulty?: string;
  description?: string;
  cuisine?: string;
  equipment?: string[];
  substitutions?: string[];
  safetyNotes?: string[];
  validation?: { label?: string; proof?: string };
  image?: string;
  imageLabel?: string;
  imageSource?: string;
  imageCredit?: string;
  ingredients?: { name: string; amount: string; unit: string; note?: string; alternatives?: string[] }[];
  steps?: string[];
};

const remembered = new Map<string, Draft>();

export function GeneratedDish({ query, enabled, onState }: { query: string; enabled: boolean; onState?: (state: { writing: boolean; ready: boolean; failed: boolean }) => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const wide = useWindowDimensions().width >= 900;
  const asked = query.trim();
  const write = enabled && shouldWriteGeneratedDish(asked);
  const [draft, setDraft] = useState<Draft | null>(remembered.get(asked.toLowerCase()) || null);
  const [phase, setPhase] = useState<'idle' | 'writing' | 'sign-in' | 'error' | 'choose'>('idle');
  const [note, setNote] = useState('');
  const [choices, setChoices] = useState<ResolutionChoice[]>([]);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!write) { setPhase('idle'); setNote(''); return undefined; }
    const key = asked.toLowerCase();
    const saved = remembered.get(key);
    if (saved && attempt === 0) { setDraft(saved); setPhase('idle'); return undefined; }
    let live = true;
    const timer = setTimeout(() => {
      setPhase('writing'); setNote(''); setChoices([]); if (attempt) setDraft(null);
      resolvePublicRecipe(asked).then((result) => {
        if (!live) return;
        if (result.status === 'needs_clarification') { setPhase('choose'); setChoices(result.clarifications || []); setNote('Choose the dish you meant.'); return; }
        if (result.status === 'failed' || result.persisted === false) { setPhase('error'); setNote(result.error || 'The recipe could not be prepared.'); return; }
        const recipe = (result.recipes || []).find((item) => item?.id && item.title) || result.recipe;
        if (!recipe?.id || !recipe.title) throw new Error(result.error || 'A complete recipe could not be written. Please try again.');
        remembered.set(key, recipe as Draft);
        setDraft(recipe as Draft); setPhase('idle');
      }).catch((error) => {
        if (!live) return;
        const status = (error as { status?: number }).status;
        if (status === 401) { setPhase('sign-in'); setNote('Sign in and Cuisine will write this recipe for you. It stays a private draft.'); return; }
        setPhase('error'); setNote(error instanceof Error ? error.message : 'A recipe could not be written.');
      });
    }, 0);
    return () => { live = false; clearTimeout(timer); };
  }, [asked, attempt, write]);
  const found = remembered.get(asked.toLowerCase()) || null;
  const { recipe: shown, pending: picturing } = useRecipePhoto(found);
  const opened = React.useRef('');
  useEffect(() => {
    if (!write || !shown?.id || opened.current === shown.id) return undefined;
    opened.current = shown.id;
    router.push(`/home/recipe/${shown.id}` as never);
    return undefined;
  }, [router, shown?.id, write]);
  useEffect(() => {
    onState?.({ writing: Boolean(write && !shown && phase !== 'error' && phase !== 'sign-in' && phase !== 'choose'), ready: Boolean(write && shown), failed: Boolean(write && !shown && (phase === 'error' || phase === 'sign-in')) });
    return () => onState?.({ writing: false, ready: false, failed: false });
  }, [onState, phase, shown, write]);
  if (!write) return null;
  const label = shown ? (() => { const word = asked.split(/\s+/)[0] || ''; const place = matchCountry(word) || matchCountry(countryOf(word)); return shown.cuisine || (place && countryOf(word) === place.name ? word[0].toUpperCase() + word.slice(1).toLowerCase() : ''); })() : '';
  const facts = shown ? [shown.prepMinutes ? `${formatMinutes(shown.prepMinutes)} prep` : '', shown.cookMinutes ? `${formatMinutes(shown.cookMinutes)} cook` : '', shown.waitMinutes ? `${formatMinutes(shown.waitMinutes)} rest` : '', shown.minutes ? `${formatMinutes(shown.minutes)} total` : '', shown.difficulty || '', shown.servings ? `${shown.servings} servings` : '', label].filter(Boolean) : [];
  const generatedLabel = shown?.validation?.label || (shown?.aiAssisted || shown?.source === 'generated' ? 'AI-generated · not kitchen-tested' : 'Recipe in Cuisine');
  return (
    <View style={{ gap: 10 }}>
      {phase === 'writing' && !shown ? <Writing dish={asked} /> : null}
      {phase === 'sign-in' && !shown ? <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <Badge text="AI recipe" />
        <Text style={[styles.title, { color: colors.text }]}>{asked}</Text>
        <Text style={[styles.body, { color: colors.textMuted }]}>{note}</Text>
        <Action label="Sign in to find or draft this recipe" onPress={() => router.push({ pathname: '/sign-in', params: { returnTo: `/explore?q=${encodeURIComponent(asked)}&mode=all` } })} />
      </View> : null}
      {phase === 'choose' && !shown ? <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        <Text style={[styles.title, { color: colors.text }]}>{note}</Text>
        {choices.map((choice) => <Action key={choice.label || choice.name} label={choice.label || choice.name} onPress={() => { const raw = String(choice.query || choice.name || choice.label || '').trim(); const gloss = raw.match(/\(([^)]+)\)/); const tail = raw.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).pop() || ''; const next = (gloss ? `${gloss[1]} ${tail}` : raw).replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim(); if (next) router.push({ pathname: '/home/preparing', params: { q: next } } as never); }} />)}
      </View> : null}
      {phase === 'error' && !shown && note ? <View style={[styles.card, { backgroundColor: colors.errorSoft, borderColor: colors.errorSoft }]}><Text style={[styles.body, { color: colors.error }]}>{note}</Text><Action label="Try again" onPress={() => { remembered.delete(asked.toLowerCase()); setAttempt((value) => value + 1); }} /></View> : null}
      {shown ? <Rise><View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        {shown.image ? <View style={styles.photoWrap}><Photo accessibilityLabel={shown.imageLabel || (shown.imageSource === 'photograph' ? `${shown.title}. Wikimedia Commons photograph of this dish.` : `${shown.title}. AI-generated image, not a photograph of this dish.`)} uri={shown.image} width={640} style={styles.photo} />{shown.imageSource === 'photograph' ? null : <View style={styles.photoBadge}><Icon name="sparkle" size={12} color="#FFFFFF" /><Text style={styles.photoBadgeText}>AI image</Text></View>}</View> : picturing ? <PhotoPending /> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><Badge text={generatedLabel} /></View>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>{shown.title}</Text>
        {facts.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{facts.map((fact) => <View key={fact} style={[styles.fact, { backgroundColor: colors.surfaceSoft }]}><Text style={[styles.factText, { color: colors.text }]}>{fact}</Text></View>)}</View> : null}
        {shown.description ? <Text style={[styles.body, { color: colors.textMuted }]}>{shown.description}</Text> : null}
        <View style={[{ gap: 18 }, wide ? { flexDirection: 'row', alignItems: 'flex-start' } : null]}>
          <View style={[{ gap: 8 }, wide ? { width: 300 } : null]}>
            <Text style={[styles.section, { color: colors.text }]}>Ingredients</Text>
            <View style={[styles.list, { borderColor: colors.line }]}>{(shown.ingredients || []).map((item, index) => <View key={`${item.name}:${index}`} style={[styles.ingredient, index ? { borderTopWidth: 1, borderTopColor: colors.line } : null]}>
              <Text style={[styles.amount, { color: colors.text }]}>{[item.amount, item.unit].filter(Boolean).join(' ')}</Text>
              <View style={{ flex: 1 }}><Text style={[styles.body, { color: colors.text }]}>{item.name}</Text>{item.note ? <Text style={[styles.small, { color: colors.textMuted }]}>{item.note}</Text> : null}{item.alternatives?.length ? <Text style={[styles.small, { color: colors.textMuted }]}>Or: {item.alternatives.join(' · ')}</Text> : null}</View>
            </View>)}</View>
          </View>
          <View style={{ flex: 1, gap: 8 }}>
            {(shown.steps || []).length ? <Text style={[styles.section, { color: colors.text }]}>Steps</Text> : null}
            {(shown.steps || []).map((step, index) => <View key={index} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
              <View style={[styles.stepNo, { backgroundColor: colors.accentSoft }]}><Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{index + 1}</Text></View>
              <Text style={[styles.body, { color: colors.text, flex: 1 }]}>{step}</Text>
            </View>)}
          </View>
        </View>
        {(shown.safetyNotes || []).length ? <View style={[styles.safety, { backgroundColor: colors.warningSoft }]}><Text style={[styles.small, { color: colors.warning, fontFamily: 'Figtree_700Bold' }]}>Food safety</Text>{(shown.safetyNotes || []).map((line) => <Text key={line} style={[styles.body, { color: colors.text }]}>{line}</Text>)}</View> : null}
        {shown.image && shown.imageSource === 'photograph' && shown.imageCredit ? <Text style={[styles.small, { color: colors.textMuted }]}>{shown.imageCredit}. This photograph shows the dish. It is not a picture of this exact preparation.</Text> : null}
        <Text style={[styles.small, { color: colors.textMuted }]}>{[shown.validation?.proof || (shown.aiAssisted || shown.source === 'generated' ? 'AI-generated and not kitchen-tested. Review the quantities and steps before cooking.' : 'Recipe in Cuisine.'), shown.image ? (shown.imageSource === 'photograph' ? '' : 'Image disclosure is shown above.') : 'No photograph: this is a written recipe.'].filter(Boolean).join(' ')}</Text>
        <Action label="Open recipe" name={`Open ${shown.title}`} onPress={() => router.push(`/home/recipe/${shown.id}`)} />
      </View></Rise> : null}
    </View>
  );
}

function Badge({ text }: { text: string }) {
  const { colors } = useTheme();
  return <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}><Icon name="sparkle" size={13} color={colors.accent} /><Text style={[styles.badgeText, { color: colors.accent }]}>{text}</Text></View>;
}

function Action({ label, name, onPress }: { label: string; name?: string; onPress: () => void }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const [hot, setHot] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={name || label} onPress={onPress} onHoverIn={() => setHot(true)} onHoverOut={() => setHot(false)} style={({ pressed }) => [styles.action, { backgroundColor: colors.accentFill, transform: [{ translateY: hot && !reduce ? -1 : 0 }, { scale: pressed && !reduce ? 0.98 : 1 }], shadowColor: colors.accentFill, shadowOpacity: hot && !reduce ? 0.28 : 0.14, shadowRadius: hot ? 16 : 10, shadowOffset: { width: 0, height: hot ? 8 : 4 } }, reduce ? null : ({ transitionProperty: 'transform, box-shadow', transitionDuration: '160ms' } as object)]}>
    <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>{label}</Text>
    <View style={{ transform: [{ translateX: hot && !reduce ? 3 : 0 }] }}><Icon name="chev" size={16} color={colors.onAccent} /></View>
  </Pressable>;
}

function PhotoPending() {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const pulse = React.useRef(new Animated.Value(0.6)).current;
  useEffect(() => { if (reduce) return undefined; const loop = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: false }), Animated.timing(pulse, { toValue: 0.6, duration: 800, useNativeDriver: false })])); loop.start(); return () => loop.stop(); }, [pulse, reduce]);
  return <Animated.View accessibilityLabel="Looking for a photograph of this recipe" style={[styles.photoWrap, { backgroundColor: colors.skeleton, opacity: pulse, alignItems: 'center', justifyContent: 'center', gap: 6 }]}><Icon name="image" size={24} color={colors.textMuted} /><Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>Looking for a photograph…</Text></Animated.View>;
}

const WRITE_STEPS = [
  { at: 0, label: 'Checking Cuisine for a published recipe' },
  { at: 3, label: 'Gathering ingredients and amounts' },
  { at: 8, label: 'Writing clear cooking steps' },
  { at: 16, label: 'Checking times, heat, and food safety' },
  { at: 28, label: 'Almost ready — opening the recipe next' },
];

// Shown while the recipe is written. Stages advance by elapsed time; the bar never claims a fake %.
function Writing({ dish }: { dish: string }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const sweep = React.useRef(new Animated.Value(0)).current;
  const pulse = React.useRef(new Animated.Value(0.55)).current;
  const [seconds, setSeconds] = useState(0);
  useEffect(() => { const timer = setInterval(() => setSeconds((value) => value + 1), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    if (reduce) return undefined;
    const loop = Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }));
    const glow = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 0.55, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
    ]));
    loop.start();
    glow.start();
    return () => { loop.stop(); glow.stop(); };
  }, [pulse, reduce, sweep]);
  const name = dish.split(/\s+/).map((word) => word ? word.charAt(0).toUpperCase() + word.slice(1) : word).join(' ');
  const active = [...WRITE_STEPS].reverse().find((step) => seconds >= step.at) || WRITE_STEPS[0];
  const doneCount = WRITE_STEPS.filter((step) => seconds >= step.at).length;
  return (
    <View accessibilityLiveRegion="polite" accessibilityLabel={`Writing ${name}. ${active.label}. ${seconds} seconds elapsed.`} style={[styles.card, styles.writeCard, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <View style={styles.writeHero}>
        <Animated.View style={[styles.writeOrb, { backgroundColor: colors.accentSoft, opacity: reduce ? 1 : pulse }]}>
          <Icon name="sparkle" size={22} color={colors.accent} />
        </Animated.View>
        <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
          <Badge text="Writing your recipe" />
          <Text style={[styles.title, { color: colors.text, fontSize: 24, lineHeight: 30 }]}>{name}</Text>
        </View>
      </View>
      <Text style={[styles.body, { color: colors.text, fontFamily: 'Figtree_600SemiBold' }]}>{active.label}</Text>
      <Text style={[styles.small, { color: colors.textMuted }]}>Usually under a minute. AI-assisted · not kitchen-tested · {seconds}s</Text>
      <View style={[styles.track, { backgroundColor: colors.surfaceSoft }]}>
        {reduce
          ? <View style={[styles.bar, { backgroundColor: colors.accent, left: 0, width: `${Math.min(92, 18 + doneCount * 16)}%`, opacity: 0.55 }]} />
          : <Animated.View style={[styles.bar, { backgroundColor: colors.accent, left: sweep.interpolate({ inputRange: [0, 1], outputRange: ['-40%', '100%'] }) }]} />}
      </View>
      <View style={{ gap: 8 }}>
        {WRITE_STEPS.map((step) => {
          const done = seconds >= step.at;
          const current = step.label === active.label;
          return (
            <View key={step.label} style={styles.writeStep}>
              <View style={[styles.writeDot, { backgroundColor: done ? colors.accentFill : colors.surfaceSoft, borderColor: current ? colors.accent : 'transparent' }]}>
                {done ? <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 11, lineHeight: 12 }}>✓</Text> : null}
              </View>
              <Text style={[styles.small, { color: current ? colors.text : colors.textMuted, fontFamily: current ? 'Figtree_700Bold' : 'Figtree_500Medium', flex: 1 }]}>{step.label}</Text>
            </View>
          );
        })}
      </View>
      <View style={{ gap: 8 }}>
        <Text style={[styles.small, { color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }]}>Recipe preview</Text>
        <View style={{ gap: 6 }}>
          {[0.92, 0.78, 0.84, 0.64].map((width, index) => (
            <Animated.View key={index} style={[styles.skeletonLine, { width: `${width * 100}%` as `${number}%`, backgroundColor: colors.skeleton, opacity: reduce ? 0.7 : pulse }]} />
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 14, overflow: 'hidden' },
  photoWrap: { marginTop: -20, marginHorizontal: -20, marginBottom: 2, aspectRatio: 16 / 9, maxHeight: 360, overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
  photoBadge: { position: 'absolute', left: 14, top: 14, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, backgroundColor: 'rgba(28,40,34,0.72)', paddingHorizontal: 9, paddingVertical: 4 },
  photoBadgeText: { color: '#FFFFFF', fontFamily: 'Figtree_600SemiBold', fontSize: 11 },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  badgeText: { fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 0.2 },
  title: { fontFamily: 'Figtree_700Bold', fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  section: { fontFamily: 'Figtree_700Bold', fontSize: 19, lineHeight: 24 },
  body: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 },
  small: { fontFamily: 'Figtree_500Medium', fontSize: 13, lineHeight: 18 },
  fact: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  factText: { fontFamily: 'Figtree_600SemiBold', fontSize: 13 },
  list: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  ingredient: { flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'flex-start' },
  amount: { width: 72, fontFamily: 'Figtree_700Bold', fontSize: 14, lineHeight: 22 },
  stepNo: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: -2 },
  safety: { borderRadius: 16, padding: 14, gap: 6 },
  action: { alignSelf: 'flex-start', minHeight: 48, borderRadius: 24, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', gap: 8 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  bar: { position: 'absolute', top: 0, bottom: 0, width: '35%', borderRadius: 3 },
  writeCard: { gap: 16, paddingVertical: 22 },
  writeHero: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  writeOrb: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  writeStep: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  writeDot: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  skeletonLine: { height: 10, borderRadius: 6 },
});
