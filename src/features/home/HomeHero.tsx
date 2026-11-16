import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { HomeSearch } from '@/features/home/HomeSearch';
import { FadeImage } from '@/features/menu/ui';
import { Icon, IconName } from '@/kit/Icon';
import { Wordmark } from '@/kit/BrandBar';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { HomeCard, cardLine, dishPath, loadSurprise } from '@/lib/homeFeed';
import { useTheme } from '@/theme/ThemeProvider';

const FALLBACK: HomeCard = { id: '', title: '', origin: '', minutes: 0, hook: '', image: '', imageSource: '', imageLabel: '', imageCredit: '', aiAssisted: false, meal: '' };

// What the picture is, in one line: a photograph with its credit, or an AI-generated image saying so. Never left unsaid.
export function provenance(card: HomeCard) {
  if (card.imageSource === 'photograph') return card.imageCredit ? (/^photo/i.test(card.imageCredit) ? card.imageCredit : `Photo: ${card.imageCredit}`) : 'Photograph';
  if (card.imageSource === 'generated') return 'AI-generated image, not a photograph of this dish';
  return '';
}

function Slot({ cards, offset, tick, reduce, first }: { cards: HomeCard[]; offset: number; tick: number; reduce: boolean; first: boolean }) {
  const active = (tick + offset) % cards.length;
  return <View style={styles.slot}>
    {cards.map((card, index) => {
      const on = index === active;
      // Only the picture on screen, the one before it (still fading out) and the next one are loaded. The rest of the
      // slideshow would otherwise download every hero picture, about 200 KB each, before the cook sees the first.
      const count = cards.length;
      const near = index === active || index === (active + 1) % count || index === (active - 1 + count) % count;
      if (!near) return null;
      const motion = Platform.OS === 'web' && !reduce ? ({ transitionProperty: 'opacity, transform', transitionDuration: '1400ms, 9000ms', transitionTimingFunction: 'ease-in-out, linear' } as object) : null;
      return <View key={card.id} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: on ? 1 : 0, transform: [{ scale: on && !reduce ? 1.07 : 1 }] }, motion]}>
        <FadeImage priority={first && index === active} decorative uri={card.image} label={card.title} style={styles.fill} />
      </View>;
    })}
  </View>;
}

const ACTIONS: { key: string; label: string; icon: IconName }[] = [
  { key: 'surprise', label: 'Surprise me', icon: 'sparkle' },
  { key: 'quick', label: 'Quick dinner', icon: 'clock' },
  { key: 'world', label: 'Explore the world', icon: 'explore' },
  { key: 'pantry', label: 'Cook with what I have', icon: 'basket' },
];

export function HomeHero({ cards }: { cards: HomeCard[] }) {
  const router = useRouter();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const wide = width >= 1024;
  const columns = width >= 900 && cards.length >= 5 ? 3 : 1;
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const shown = cards.length ? cards : [FALLBACK];
  useEffect(() => {
    if (reduce || cards.length < 2) return undefined;
    const timer = setInterval(() => setTick((value) => value + 1), 7000);
    return () => clearInterval(timer);
  }, [reduce, cards.length]);
  // The first screen holds the search, the four choices, and the phone's bottom bar without scrolling.
  const room = height - (wide ? 64 : 64);
  const frame = Math.max(wide ? 560 : 540, Math.min(room, wide ? 720 : 760));
  const lead = shown[tick % shown.length];
  // On a short phone the hero is taller than the room above the tab bar, so the caption is lifted clear of the bar.
  const captionLift = wide ? 0 : Math.max(0, frame - (height - 64));

  const surprise = async () => {
    if (busy) return;
    setBusy(true); setProblem('');
    try {
      const dish = await loadSurprise(cards.map((card) => card.id));
      router.push(dishPath(dish) as never);
    } catch {
      setProblem('Could not pick a dish just now. Try again.');
    } finally { setBusy(false); }
  };
  const run = (key: string) => {
    if (key === 'surprise') { void surprise(); return; }
    if (key === 'quick') router.push('/explore?meal=dinner&time=30&mode=all' as never);
    else if (key === 'world') router.push('/home/atlas' as never);
    else router.push('/home/ingredients-discovery?pantry=1' as never);
  };

  const gradient: string[] = ['rgba(18,10,4,0.42)', 'rgba(18,10,4,0.10)', 'rgba(18,10,4,0.55)', 'rgba(18,10,4,0.88)'];
  return <View style={[styles.hero, { height: frame, backgroundColor: '#1B130C' }]}>
    <View style={[StyleSheet.absoluteFill, styles.photos]}>
      {cards.length ? Array.from({ length: columns }, (_, column) => <Slot key={column} cards={shown} offset={column * 2} tick={tick} reduce={reduce} first={column === 0} />) : null}
    </View>
    <LinearGradient pointerEvents="none" colors={gradient} locations={[0, 0.3, 0.62, 1]} style={StyleSheet.absoluteFill} />
    {wide ? null : <View style={styles.phoneBar}><Wordmark color="#FFFFFF" size={20} /></View>}
    <View style={[styles.content, captionLift ? { bottom: 56 + captionLift } : null]}><View style={styles.column}>
      <Text accessibilityRole="header" style={[styles.title, wide ? null : styles.titlePhone]}>What are you craving today?</Text>
      <Text style={[styles.lead, wide ? null : styles.leadPhone]}>Name a dish, a country, or what is already in your kitchen.</Text>
      <HomeSearch onDark />
      <View style={[styles.actions, wide ? styles.actionsWide : null]}>
        {ACTIONS.map((item) => <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ busy: item.key === 'surprise' && busy }} onPress={() => run(item.key)} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [styles.action, wide ? null : styles.actionPhone, { backgroundColor: pressed || hovered ? 'rgba(255,255,255,0.30)' : 'rgba(255,255,255,0.18)' }]}>
          <Icon name={item.icon} size={16} color="#FFFFFF" />
          <Text numberOfLines={2} style={[styles.actionText, { flexShrink: 1, textAlign: 'center' }]}>{item.key === 'surprise' && busy ? 'Choosing…' : item.label}</Text>
        </Pressable>)}
      </View>
      {problem ? <Text accessibilityLiveRegion="polite" style={styles.problem}>{problem}</Text> : null}
    </View></View>
    {lead.id ? <Pressable accessibilityRole="link" accessibilityLabel={`${lead.title}${lead.origin ? `, ${lead.origin}` : ''}. ${provenance(lead)}. Open recipe`} onPress={() => router.push(dishPath(lead) as never)} style={[styles.caption, wide ? styles.captionWide : null, wide ? null : { bottom: 10 + captionLift }]}>
      <Text numberOfLines={1} style={styles.captionTitle}>{lead.title}{cardLine(lead) ? ` · ${cardLine(lead)}` : ''}</Text>
      {provenance(lead) ? <Text numberOfLines={1} style={styles.captionNote}>{provenance(lead)}</Text> : null}
    </Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  hero: { width: '100%', position: 'relative', zIndex: 5 },
  photos: { flexDirection: 'row', overflow: 'hidden' },
  slot: { flex: 1, position: 'relative', overflow: 'hidden', marginRight: 2 },
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  phoneBar: { position: 'absolute', top: 10, left: 14, right: 14, zIndex: 6 },
  content: { position: 'absolute', left: 0, right: 0, bottom: 56, paddingHorizontal: 16, zIndex: 8 },
  column: { width: '100%', maxWidth: 780, alignSelf: 'center', gap: 14 },
  title: { color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 56, lineHeight: 60, letterSpacing: -1.8, textAlign: 'center', ...(Platform.OS === 'web' ? ({ textShadow: '0 2px 24px rgba(0,0,0,0.45)' } as object) : null) },
  titlePhone: { fontSize: 36, lineHeight: 40, letterSpacing: -1.1, textAlign: 'left' },
  leadPhone: { textAlign: 'left', fontSize: 16, lineHeight: 22 },
  lead: { color: 'rgba(255,255,255,0.88)', fontFamily: 'Figtree_500Medium', fontSize: 16, lineHeight: 23, textAlign: 'center', ...(Platform.OS === 'web' ? ({ textShadow: '0 1px 12px rgba(0,0,0,0.5)' } as object) : null) },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionsWide: { justifyContent: 'center' },
  action: { minHeight: 48, borderRadius: 999, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.38)', ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(10px)' } as object) : null) },
  actionPhone: { flexBasis: '47%', flexGrow: 1, paddingHorizontal: 10 },
  actionText: { color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 15 },
  problem: { color: '#FFFFFF', fontFamily: 'Figtree_600SemiBold', fontSize: 14 },
  caption: { position: 'absolute', left: 16, right: 16, bottom: 10, zIndex: 7, minHeight: 36, justifyContent: 'center' },
  captionWide: { left: 28, right: 220, bottom: 16 },
  captionTitle: { color: '#FFFFFF', fontFamily: 'Figtree_700Bold', fontSize: 13 },
  captionNote: { color: 'rgba(255,255,255,0.78)', fontFamily: 'Figtree_500Medium', fontSize: 11, marginTop: 1 },
});
