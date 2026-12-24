import {useTheme} from '@/theme/ThemeProvider';
import type {ThemeColors} from '@/theme/tokens';
import { useEffect, useState, useMemo } from 'react';
import { AccessibilityInfo, Animated, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

const MATCHING = new Set(['Finding store', 'Checking products']);
const OFFERS = new Set(['Checking prices', 'Checking deals']);
const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

type Source = { name?: string; domain?: string; url?: string; store?: string; checkedAt?: string; kind?: string; opened?: boolean };
type Item = { need?: string; product?: string; packages?: number; packLabel?: string; price?: number; substitution?: string; estimate?: boolean; minWeight?: string; url?: string };
type Offer = { label?: string; reason?: string; link?: string; applied?: boolean; clip?: boolean; amount?: number };
type Row = {
  retailer: string; domain?: string; status?: string; priced?: number | null; of?: number | null;
  subtotal?: number | null; withCoupon?: number | null; evidence?: string; partial?: boolean; complete?: boolean;
  store?: string; items?: Item[]; offers?: Offer[]; sources?: Source[]; provisional?: boolean;
};
type Card = {
  title?: string; servings?: number; zip?: string; fulfillment?: string; usedDefault?: boolean;
  headlineKind?: string; winner?: { retailer: string; subtotal: number; evidence: string } | null;
  bothOutcomes?: string; excluded?: { name: string; because: string }[]; rows?: Row[];
};
export type MealPanel = {
  requestId: string; running: boolean; stopped?: boolean; title: string; servings: number;
  zip: string; fulfillment: string; stores: string[]; rows: Row[]; card?: Card | null;
  sourcesOpen?: boolean; itemsOpen?: boolean;
};

function money(amount: number) {
  return `$${amount.toFixed(2)}`;
}

function spokenCount(servings: number) {
  return WORDS[servings] || String(servings || '');
}

function presentTitle(value: string) {
  const text = value.trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

function liveLabel(status = '') {
  if (MATCHING.has(status)) return 'Matching ingredients';
  if (OFFERS.has(status)) return 'Checking offers';
  if (status === "Couldn't verify" || status === 'Partial results') return '';
  return status;
}

function sourceUrl(row: Row) {
  return (row.sources || []).find((source) => source.url && (source.opened || source.kind === 'store-link'))?.url || '';
}

function Pulse({ active }: { active: boolean }) {
  const {colors}=useTheme();const styles=useMemo(()=>mealStyles(colors),[colors]);
  const opacity = useState(() => new Animated.Value(1))[0];
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduce);
    void AccessibilityInfo.isReduceMotionEnabled?.().then(setReduce);
    return () => sub?.remove?.();
  }, []);
  useEffect(() => {
    if (!active || reduce) {
      opacity.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.3, duration: 900, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 900, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, opacity, reduce]);
  if (!active) return null;
  return <Animated.View style={[styles.dot, reduce ? null : { opacity }]} />;
}

export function MealSearchPanel({
  panel, onStop, onRetry, onToggle,
}: {
  panel: MealPanel;
  onStop: () => void;
  onRetry: (retailer: string) => void;
  onToggle: (key: 'sourcesOpen' | 'itemsOpen') => void;
}) {
  const {colors}=useTheme();const styles=useMemo(()=>mealStyles(colors),[colors]);
  const card = panel.card;
  const title = card?.title || panel.title;
  const servings = card?.servings || panel.servings;
  const sourceRows = card?.rows?.length ? card.rows : panel.rows;
  const couponLead = card?.bothOutcomes
    ? sourceRows.find((row) => row.withCoupon != null && card.winner && row.withCoupon < card.winner.subtotal)
    : undefined;
  const leadName = couponLead?.retailer || card?.winner?.retailer || '';
  const rows = [...sourceRows].sort((a, b) => {
    if (!card || panel.running) {
      return panel.stores.indexOf(a.retailer) - panel.stores.indexOf(b.retailer);
    }
    if (a.retailer === leadName) return -1;
    if (b.retailer === leadName) return 1;
    return panel.stores.indexOf(a.retailer) - panel.stores.indexOf(b.retailer);
  });
  const lead = rows.find((row) => row.retailer === leadName);
  const other = rows.find((row) => row.retailer !== leadName && row.subtotal != null);
  const leadPrice = couponLead?.withCoupon ?? lead?.subtotal ?? null;
  const gap = leadPrice != null && other?.subtotal != null ? Math.round((other.subtotal - leadPrice) * 100) / 100 : 0;
  const online = card?.headlineKind === 'online';
  const heard = rows.map((row) => `${row.domain || row.retailer} ${panel.running ? (liveLabel(row.status) || row.status || '') : (row.subtotal != null ? money(row.subtotal) : 'Price unavailable')}`).join('. ');

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>{presentTitle(title)}{servings ? ` for ${spokenCount(servings)}` : ''}</Text>
      <Text style={styles.context}>{panel.fulfillment === 'delivery' ? 'Delivery' : 'Pickup'} near {panel.zip}</Text>
      {card?.usedDefault ? <Text style={styles.quiet}>Recipe default, {card.servings} servings</Text> : null}
      {card?.excluded?.length ? <Text style={styles.quiet}>Left out {card.excluded.map((item) => item.name).join(', ')}</Text> : null}
      <Text accessibilityLiveRegion="polite" style={styles.sr}>{panel.stopped ? 'Search stopped' : heard}</Text>
      <View style={styles.rows}>
        {rows.map((row) => {
          const active = Boolean(panel.running && (MATCHING.has(row.status || '') || OFFERS.has(row.status || '')));
          const priced = row.priced != null && row.of ? `${row.priced} of ${row.of} items priced` : '';
          const unavailable = !panel.running && row.subtotal == null;
          const shown = couponLead?.retailer === row.retailer && row.withCoupon != null ? row.withCoupon : row.subtotal;
          const clip = (row.offers || []).find((offer) => offer.applied && offer.clip);
          const uncertain = (row.offers || []).find((offer) => !offer.applied && offer.reason === 'eligibility unverified');
          const url = sourceUrl(row);
          const accent = Boolean(card && !panel.running && row.retailer === leadName && shown != null);
          return (
            <View key={row.retailer} style={styles.row}>
              <View style={styles.line}>
                <Pulse active={active} />
                {url ? (
                  <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(url)} style={styles.nameHit}>
                    <Text style={styles.store}>{row.domain || row.retailer}</Text>
                  </Pressable>
                ) : <Text style={styles.store}>{row.domain || row.retailer}</Text>}
                {shown != null ? <Text style={[styles.price, accent ? styles.priceLead : null]}>{money(shown)}</Text> : (
                  <Text style={styles.status}>{panel.running ? (liveLabel(row.status) || 'Matching ingredients') : (row.partial && priced ? priced : 'Price unavailable')}</Text>
                )}
              </View>
              {shown != null && row.partial && priced ? <Text style={styles.note}>{priced}</Text> : null}
              {accent && couponLead ? <Text style={styles.note}>{`With eligible ${clip?.amount ? `${money(clip.amount)} ` : ''}coupon · Clip required`}</Text> : null}
              {accent && couponLead && row.subtotal != null ? <Text style={styles.note}>{money(row.subtotal)} without coupon</Text> : null}
              {accent && !couponLead && online ? <Text style={styles.note}>Lowest online estimate</Text> : null}
              {accent && !couponLead && !online && card?.headlineKind === 'local' ? <Text style={styles.note}>{`Lowest verified ${panel.fulfillment === 'delivery' ? 'delivery' : 'pickup'} price`}</Text> : null}
              {uncertain ? <Text style={styles.note}>Eligibility unverified</Text> : null}
              {!panel.running && unavailable ? (
                <Pressable accessibilityRole="button" onPress={() => onRetry(row.retailer)} style={styles.textHit}><Text style={styles.textAction}>Retry</Text></Pressable>
              ) : null}
              {(row.offers || []).filter((offer) => offer.link && (offer.applied || offer.clip)).map((offer, index) => (
                <Pressable key={`${row.retailer}-coupon-${index}`} accessibilityRole="link" onPress={() => void Linking.openURL(offer.link || '')} style={styles.textHit}>
                  <Text style={styles.textAction}>View coupon</Text>
                </Pressable>
              ))}
            </View>
          );
        })}
      </View>
      {card && !panel.running && gap > 0 && lead ? <Text style={styles.gap}>{money(gap)} less at {lead.retailer}</Text> : null}
      {!panel.running ? <Text style={styles.quiet}>{online || !rows.some((row) => row.evidence === 'local' && row.subtotal != null) ? `Local ${panel.fulfillment === 'delivery' ? 'delivery' : 'pickup'} prices unverified · Before tax and fees` : 'Before tax and fees'}</Text> : null}
      {panel.running ? <Pressable accessibilityRole="button" onPress={onStop} style={styles.textHit}><Text style={styles.textAction}>Stop search</Text></Pressable> : null}
      {card && !panel.running ? (
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => onToggle('itemsOpen')} style={styles.textHit}><Text style={styles.textAction}>View groceries</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => onToggle('sourcesOpen')} style={styles.textHit}><Text style={styles.textAction}>Sources</Text></Pressable>
        </View>
      ) : null}
      {panel.itemsOpen && card ? rows.flatMap((row) => (row.items || []).map((item, index) => (
        <View key={`${row.retailer}-item-${index}`} style={styles.detail}>
          <Text style={styles.quiet}>{row.retailer} · {item.packages || 1} × {item.packLabel || 'package'} · {item.product}{item.price != null ? ` · ${money(item.price)}` : ''}</Text>
          {item.substitution ? <Text style={styles.quiet}>Substitution · {item.substitution}</Text> : null}
          {item.estimate ? <Text style={styles.quiet}>Estimate · minimum {item.minWeight}</Text> : null}
        </View>
      ))) : null}
      {panel.sourcesOpen && card ? rows.flatMap((row) => (row.sources || []).filter((source) => source.url).map((source, index) => (
        <Pressable key={`${row.retailer}-source-${index}`} accessibilityRole="link" onPress={() => void Linking.openURL(source.url || '')} style={styles.detail}>
          <Text style={styles.quiet}>{source.domain || source.name} · {source.kind === 'store-link' ? 'Store link' : 'Checked'}{source.checkedAt ? ` · ${source.checkedAt}` : ''}</Text>
        </Pressable>
      ))) : null}
    </View>
  );
}

function mealStyles(colors:ThemeColors){return StyleSheet.create({
  panel: {
    marginTop: 8,
    paddingHorizontal: 18,
    paddingVertical: 20,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    gap: 8,
  },
  title: { color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  context: { color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 15, lineHeight: 20 },
  quiet: { color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 },
  sr: { position: 'absolute', width: 1, height: 1, overflow: 'hidden' },
  rows: { marginTop: 10, gap: 16 },
  row: { gap: 2 },
  line: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  nameHit: { flex: 1 },
  store: { flex: 1, color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 16 },
  status: { color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, textAlign: 'right' },
  price: { color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 22, fontVariant: ['tabular-nums'] },
  priceLead: { color: colors.accent },
  note: { color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18, textAlign: 'right' },
  gap: { color: colors.text, fontFamily: 'Figtree_500Medium', fontSize: 15, marginTop: 6 },
  textHit: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  textAction: { color: colors.accent, fontFamily: 'Figtree_500Medium', fontSize: 15 },
  actions: { flexDirection: 'row', gap: 22 },
  detail: { paddingVertical: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent, marginBottom: 2 },
});
}
