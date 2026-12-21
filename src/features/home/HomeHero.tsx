import { LinearGradient } from 'expo-linear-gradient';
import { useWindowDimensions } from '@/kit/appWindow';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { HomeSearch } from '@/features/home/HomeSearch';
import { DishPhoto } from '@/features/menu/ui';
import { Wordmark } from '@/kit/BrandBar';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { HomeCard, cardLine, cardRecipe, dishPath } from '@/lib/homeFeed';

const FALLBACK: HomeCard = { id: '', title: '', origin: '', minutes: 0, hook: '', image: '', imageSource: '', imageLabel: '', imageCredit: '', imageLevel: 0, aiAssisted: false, meal: '' };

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
      const count = cards.length;
      const near = index === active || index === (active + 1) % count || index === (active - 1 + count) % count;
      if (!near) return null;
      const motion = Platform.OS === 'web' && !reduce ? ({ transitionProperty: 'opacity, transform', transitionDuration: '1600ms, 10000ms', transitionTimingFunction: 'ease-in-out, linear' } as object) : null;
      return <View key={card.id} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: on ? 1 : 0, transform: [{ scale: on && !reduce ? 1.04 : 1 }] }, motion]}>
        {card.image ? <DishPhoto priority={first && index === active} slot={first && index === active ? 960 : 480} decorative recipe={cardRecipe(card)} style={styles.fill} /> : null}
      </View>;
    })}
  </View>;
}

// Intelligence-first command center: ask Cuisine first. Paths live once, under the hero.
export function HomeHero({ cards }: { cards: HomeCard[] }) {
  const router = useRouter();
  const reduce = useReduceMotion();
  const { width, height } = useWindowDimensions();
  const wide = width >= 1024;
  const [tick, setTick] = useState(0);
  const shown = cards.length ? cards : [FALLBACK];
  useEffect(() => {
    if (reduce || cards.length < 2) return undefined;
    const timer = setInterval(() => setTick((value) => value + 1), 8000);
    return () => clearInterval(timer);
  }, [reduce, cards.length]);
  const room = height - 64;
  // Keep the first screen short enough for search + pantry + a few dishes on desktop.
  const frame = Math.max(wide ? 520 : 560, Math.min(room * (wide ? 0.72 : 0.88), wide ? 640 : 720));
  const preview = shown.slice(0, wide ? 3 : 0);

  return (
    <View style={[styles.hero, { height: frame, backgroundColor: '#0F1C16' }]}>
      <View style={[StyleSheet.absoluteFill, styles.photos]}>
        {cards.length ? <Slot cards={shown} offset={0} tick={tick} reduce={reduce} first /> : null}
      </View>
      <LinearGradient
        pointerEvents="none"
        colors={['rgba(15,28,22,0.55)', 'rgba(15,28,22,0.2)', 'rgba(15,28,22,0.55)', 'rgba(15,28,22,0.94)']}
        locations={[0, 0.3, 0.58, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.top}>
        <Wordmark color="#FFFFFF" size={wide ? 26 : 22} />
      </View>
      <View style={[styles.content, wide ? styles.contentWide : null]}>
        <Text style={styles.eyebrow}>Your personal culinary intelligence</Text>
        <Text accessibilityRole="header" style={[styles.title, wide ? null : styles.titlePhone]}>
          What can we create today?
        </Text>
        <Text style={styles.lead}>
          From an idea to an unforgettable meal. Cuisine understands, plans, and cooks with you.
        </Text>
        <HomeSearch onDark />
        {preview.length ? (
          <View style={styles.previewRow}>
            {preview.map((card) => (
              <Pressable
                key={card.id}
                accessibilityRole="link"
                accessibilityLabel={`${card.title}. Open recipe`}
                onPress={() => router.push(dishPath(card) as never)}
                style={styles.previewChip}
              >
                <Text numberOfLines={1} style={styles.previewTitle}>{card.title}</Text>
                {cardLine(card) ? <Text numberOfLines={1} style={styles.previewNote}>{cardLine(card)}</Text> : null}
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', position: 'relative', zIndex: 5, overflow: 'hidden' },
  photos: { overflow: 'hidden' },
  slot: { flex: 1, position: 'relative', overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, width: '100%', height: '100%' },
  top: { position: 'absolute', top: 16, left: 20, right: 20, zIndex: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topLinks: { flexDirection: 'row', gap: 20 },
  topLink: { color: 'rgba(255,255,255,0.9)', fontFamily: 'Figtree_600SemiBold', fontSize: 14 },
  content: { position: 'absolute', left: 0, right: 0, bottom: 28, paddingHorizontal: 20, zIndex: 8, gap: 10 },
  contentWide: { left: 40, right: 'auto', width: 680, bottom: 36, paddingHorizontal: 0 },
  eyebrow: { color: 'rgba(250,250,247,0.78)', fontFamily: 'Figtree_600SemiBold', fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  title: { color: '#FAFAF7', fontFamily: 'Figtree_700Bold', fontSize: 42, lineHeight: 46, letterSpacing: -1.2 },
  titlePhone: { fontSize: 32, lineHeight: 36, letterSpacing: -0.8 },
  lead: { color: 'rgba(250,250,247,0.88)', fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24, maxWidth: 480 },
  capabilities: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  capability: { width: '48%', minWidth: 148, flexGrow: 1, minHeight: 64, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  capabilityIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  capabilityLabel: { color: '#FAFAF7', fontFamily: 'Figtree_700Bold', fontSize: 14 },
  capabilityLine: { color: 'rgba(250,250,247,0.72)', fontFamily: 'Figtree_400Regular', fontSize: 12, lineHeight: 16 },
  previewRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  previewChip: { maxWidth: 200, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: 'rgba(250,250,247,0.12)', borderWidth: 1, borderColor: 'rgba(250,250,247,0.18)' },
  previewTitle: { color: '#FAFAF7', fontFamily: 'Figtree_600SemiBold', fontSize: 13 },
  previewNote: { color: 'rgba(250,250,247,0.7)', fontFamily: 'Figtree_400Regular', fontSize: 11, marginTop: 2 },
});
