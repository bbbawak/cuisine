import React, { useRef, useState } from 'react';
import { Linking, Platform, Pressable, Share, Text, View } from 'react-native';
import type { ShopItem } from '@/lib/kitchen';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import { useTheme } from '@/theme/ThemeProvider';

const STORES = [
  ['Kroger', 'https://www.kroger.com/'],
  ['Publix', 'https://www.publix.com/shop-online'],
  ['ALDI', 'https://www.aldi.us/store/aldi/pages/grocery-delivery'],
  ['DoorDash', 'https://www.doordash.com/p/grocery-delivery/'],
  ['Uber Eats', 'https://www.ubereats.com/near-me/grocery'],
  ['Instacart', 'https://www.instacart.com/'],
] as const;

export function GroceryCheckout({ items }: { items: ShopItem[] }) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [handoff, setHandoff] = useState<{ key: string; url: string }>();
  const pending = useRef(false);
  const groceries = items.filter((item) => !item.done).map(({ name, amount }) => ({ name, amount }));
  const cartKey = JSON.stringify(groceries);
  const url = handoff?.key === cartKey ? handoff.url : '';
  if (!groceries.length) return null;

  const browse = (destination: string) => {
    setError('');
    void Linking.openURL(destination).catch(() => setError('Couldn’t open that store. Please try again.'));
  };
  const shareList = async () => {
    const message = groceries.map(({ name, amount }) => amount ? `${amount} ${name}` : name).join('\n');
    setError('');
    try {
      if (Platform.OS === 'web' && navigator.clipboard) {
        await navigator.clipboard.writeText(message);
        setCopied(true);
      } else if (Platform.OS === 'web' && navigator.share) {
        await navigator.share({ title: 'Cuisine groceries', text: message });
      } else {
        await Share.share({ message });
      }
    } catch (problem) {
      if (!(problem instanceof Error && problem.name === 'AbortError')) setError('Couldn’t share your list. Please try again.');
    }
  };
  const prepare = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await requestJson<{ url: string }>(
        `${getApiUrl()}/api/shopping/instacart`,
        { method: 'POST', body: JSON.stringify({ items: groceries }) },
        'Couldn’t prepare your Instacart list.',
        16000,
      );
      setHandoff({ key: cartKey, url: result.url });
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Couldn’t prepare your Instacart list.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return (
    <View style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 20, padding: 16, gap: 10, backgroundColor: colors.surface }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Shop your groceries</Text>
      <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Transfer unchecked items to Instacart, choose a nearby store, and review your cart there.</Text>
      <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy}
        onPress={() => { if (url) browse(url); else void prepare(); }}
        style={{ backgroundColor: colors.cta, borderRadius: 24, minHeight: 44, paddingHorizontal: 16, alignSelf: 'flex-start', justifyContent: 'center' }}>
        <Text style={{ color: colors.onCta, fontFamily: 'Figtree_700Bold' }}>
          {busy ? 'Preparing your list…' : url ? 'Choose a store on Instacart' : 'Send list to Instacart'}
        </Text>
      </Pressable>
      {error ? <Text accessibilityLiveRegion="polite" style={{ color: colors.error }}>{error}</Text> : null}
      <Pressable accessibilityRole="button" onPress={() => void shareList()}
        style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
        <Text accessibilityLiveRegion="polite" style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>
          {Platform.OS === 'web' ? (copied ? 'Copy list again' : 'Copy grocery list') : 'Share grocery list'}
        </Text>
      </Pressable>
      <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Browse stores separately. Add items there and check out with your retailer account.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {STORES.map(([name, destination]) => (
          <Pressable key={name} accessibilityRole="link" accessibilityLabel={`Browse ${name}`} onPress={() => browse(destination)}
            style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 22, minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' }}>
            <Text style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}>{name} ↗</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
