import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

// Fixed-size pages keep the rendered list bounded as a collection grows.
export function useResultPage<T>(items: T[], size = 12, key = '') {
  const [position, setPosition] = useState({ key, index: 0 });
  const pages = Math.max(1, Math.ceil(items.length / size));
  const index = position.key === key ? Math.min(position.index, pages - 1) : 0;
  return {
    items: items.slice(index * size, (index + 1) * size),
    index, pages,
    previous: () => setPosition({ key, index: Math.max(0, index - 1) }),
    next: () => setPosition({ key, index: Math.min(pages - 1, index + 1) }),
  };
}

export function ResultPager({ page, label = 'results' }: { page: { index: number; pages: number; previous: () => void; next: () => void }; label?: string }) {
  const { colors } = useTheme();
  if (page.pages <= 1) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 8 }}>
      {[false, true].map((forward) => {
        const disabled = forward ? page.index >= page.pages - 1 : page.index === 0;
        return <React.Fragment key={String(forward)}>{forward ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14 }}>Page {page.index + 1}</Text> : null}<Pressable accessibilityRole="button" accessibilityLabel={`${forward ? 'Next' : 'Previous'} ${label}`} accessibilityState={{ disabled }} disabled={disabled} onPress={forward ? page.next : page.previous} style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, opacity: disabled ? 0.4 : 1, justifyContent: 'center' }}><Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{forward ? 'Next' : 'Previous'}</Text></Pressable></React.Fragment>;
      })}
    </View>
  );
}
