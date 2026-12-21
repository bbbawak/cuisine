import { Redirect, useRouter } from 'expo-router';
import { useWindowDimensions } from '@/kit/appWindow';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DIRECTIONS, DirectionId, SELECTION_REASON, SELECTED_DIRECTION, COOK_DIRECTION } from '@/theme/directions';

// Interactive preview of the three Cuisine creative directions. Development only.
export default function DirectionsRoute() {
  return __DEV__ ? <DirectionsGallery /> : <Redirect href="/home" />;
}

function DirectionsGallery() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [active, setActive] = useState<DirectionId>(SELECTED_DIRECTION);
  const d = DIRECTIONS[active];
  const wide = width >= 900;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: d.background }} contentContainerStyle={{ paddingBottom: 80 }}>
      <View style={[styles.bar, { backgroundColor: d.surface, borderBottomColor: d.line }]}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back">
          <Text style={{ color: d.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>← Back</Text>
        </Pressable>
        <Text style={{ color: d.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Cuisine directions</Text>
        <View style={{ width: 48 }} />
      </View>

      <View style={[styles.tabs, { paddingHorizontal: wide ? 40 : 16 }]}>
        {(['A', 'B', 'C'] as DirectionId[]).map((id) => {
          const on = id === active;
          return (
            <Pressable
              key={id}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => setActive(id)}
              style={[styles.tab, { backgroundColor: on ? d.accentFill : 'transparent', borderColor: d.line }]}
            >
              <Text style={{ color: on ? d.onAccent : d.text, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{id}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.hero, { backgroundColor: d.wash, minHeight: wide ? 520 : 560 }]}>
        <View style={styles.heroPhoto}>
          <View style={[StyleSheet.absoluteFill, { backgroundColor: active === 'B' ? '#1a2420' : active === 'C' ? '#2a2218' : '#1a2e24' }]} />
        </View>
        <View style={[styles.heroCopy, { maxWidth: wide ? 560 : undefined }]}>
          <View style={[styles.photoHint, { backgroundColor: 'rgba(0,0,0,0.35)' }]}>
            <Text style={{ color: '#fff', fontFamily: 'Fraunces_600SemiBold', fontSize: 16 }}>
              {active === 'A' ? 'Eru with crayfish' : active === 'B' ? 'Cooking session' : 'Cameroon · Central Africa'}
            </Text>
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontFamily: 'Figtree_400Regular', fontSize: 12 }}>
              {active === 'A' ? 'Photography is the hero' : active === 'B' ? 'Product chrome over charcoal' : 'Place before the plate'}
            </Text>
          </View>
          <Text style={[styles.kicker, { color: active === 'A' ? 'rgba(255,255,255,0.7)' : d.textMuted }]}>
            {active === 'A' ? 'DISCOVER THE WORLD THROUGH FOOD' : active === 'B' ? 'CUISINE COOK' : 'WORLD TABLE'}
          </Text>
          <Text style={[
            styles.headline,
            {
              color: active === 'A' ? '#FFFFFF' : d.text,
              fontFamily: d.display === 'serif' ? 'Fraunces_600SemiBold' : 'Figtree_700Bold',
              fontSize: wide ? 48 : 36,
              lineHeight: wide ? 54 : 42,
            },
          ]}>
            {active === 'A' ? 'A world of flavor awaits.' : active === 'B' ? 'Cook with precision.' : 'Where in the world tonight?'}
          </Text>
          <Text style={{ color: active === 'A' ? 'rgba(255,255,255,0.82)' : d.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 24 }}>
            {d.promise}
          </Text>
          <View style={[styles.search, { backgroundColor: active === 'A' ? 'rgba(255,255,255,0.92)' : d.surface, borderColor: d.line, borderRadius: d.radiusButton + 4 }]}>
            <Text style={{ color: d.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 15, flex: 1 }}>What would you love to cook today?</Text>
            <View style={[styles.mic, { backgroundColor: d.accentFill, borderRadius: d.radiusButton }]}>
              <Text style={{ color: d.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 12 }}>Ask</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {(active === 'A'
              ? ['Explore the world', 'Dinner inspiration']
              : active === 'B'
                ? ['Start cooking', 'Open Cuisine Chef']
                : ['Cameroon', 'Japan', 'Mexico']
            ).map((label) => (
              <View key={label} style={[styles.cta, { backgroundColor: active === 'A' ? 'rgba(255,255,255,0.14)' : d.accentSoft, borderColor: active === 'A' ? 'rgba(255,255,255,0.35)' : d.line, borderRadius: d.radiusButton }]}>
                <Text style={{ color: active === 'A' ? '#fff' : d.accent, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{label}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      <View style={{ paddingHorizontal: wide ? 40 : 16, paddingTop: 32, gap: 20, maxWidth: 880, alignSelf: 'center', width: '100%' }}>
        <Text style={{ color: d.text, fontFamily: 'Fraunces_600SemiBold', fontSize: 28 }}>{d.name}</Text>
        <Text style={{ color: d.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 23 }}>{SELECTION_REASON}</Text>
        <View style={[styles.swatches, { backgroundColor: d.surface, borderColor: d.line, borderRadius: d.radiusCard }]}>
          {[
            ['Paper', d.background],
            ['Surface', d.surface],
            ['Accent', d.accent],
            ['Signal', d.signal],
            ['Wash', d.wash],
          ].map(([label, hex]) => (
            <View key={`${active}-${label}`} style={{ alignItems: 'center', gap: 6 }}>
              <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: hex, borderWidth: 1, borderColor: d.line }} />
              <Text style={{ color: d.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 11 }}>{label}</Text>
              <Text style={{ color: d.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 10 }}>{hex}</Text>
            </View>
          ))}
        </View>
        <Text style={{ color: d.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>
          Production lock: Discover = {SELECTED_DIRECTION} · Cook = {COOK_DIRECTION}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open redesigned home"
          onPress={() => router.push('/home')}
          style={[styles.lock, { backgroundColor: d.accentFill, borderRadius: d.radiusButton }]}
        >
          <Text style={{ color: d.onAccent, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Open Cuisine home</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 54, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  tabs: { flexDirection: 'row', gap: 8, paddingVertical: 16 },
  tab: { minHeight: 40, minWidth: 48, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { position: 'relative', overflow: 'hidden' },
  heroPhoto: { ...StyleSheet.absoluteFillObject },
  heroCopy: { paddingHorizontal: 20, paddingTop: 48, paddingBottom: 36, gap: 14, zIndex: 2 },
  photoHint: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, gap: 2, marginBottom: 4 },
  kicker: { fontFamily: 'Figtree_600SemiBold', fontSize: 11, letterSpacing: 1.4 },
  headline: { letterSpacing: -1 },
  search: { minHeight: 54, borderWidth: 1, paddingLeft: 16, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  mic: { minHeight: 38, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  cta: { minHeight: 42, paddingHorizontal: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, padding: 16, borderWidth: 1 },
  lock: { minHeight: 52, alignItems: 'center', justifyContent: 'center' },
});
