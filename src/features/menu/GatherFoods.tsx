import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Platform, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

export type FoodPile = { label: string; items: string[] };

export function useReduceMotion() {
  const [reduce, setReduce] = React.useState(false);
  useEffect(() => {
    let stop = () => undefined;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      const apply = () => setReduce(media.matches);
      apply();
      media.addEventListener?.('change', apply);
      stop = () => media.removeEventListener?.('change', apply);
    } else {
      AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => undefined);
      const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
      stop = () => sub.remove();
    }
    return stop;
  }, []);
  return reduce;
}

export function GatherFoods({ groups, onDone }: { groups: FoodPile[]; onDone: () => void }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const finish = useRef(onDone);
  finish.current = onDone;
  const piles = groups.filter((group) => group.items.length).slice(0, 3);
  const signature = piles.map((group) => `${group.label}:${group.items.join('|')}`).join(';');

  useEffect(() => {
    if (reduce || !signature) {
      finish.current();
      return undefined;
    }
    progress.setValue(0);
    const motion = Animated.sequence([
      Animated.timing(progress, { toValue: 0.4, duration: 280, useNativeDriver: false }),
      Animated.timing(progress, { toValue: 1, duration: 420, useNativeDriver: false }),
    ]);
    const timer = setTimeout(() => finish.current(), 900);
    motion.start(({ finished }) => {
      if (finished) finish.current();
    });
    return () => {
      clearTimeout(timer);
      motion.stop();
    };
  }, [reduce, signature, progress]);

  if (reduce || !piles.length) return null;

  const spread = piles.length === 1 ? [0] : piles.length === 2 ? [-72, 72] : [-96, 0, 96];

  return (
    <View accessibilityRole="text" accessibilityLabel={`Combining ${piles.map((group) => group.label).join(', ')}`} style={{ minHeight: 210, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ height: 150, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
        {piles.map((group, index) => {
          const shift = progress.interpolate({ inputRange: [0.4, 1], outputRange: [spread[index] || 0, 0] });
          const fade = progress.interpolate({ inputRange: [0, 0.25, 0.85, 1], outputRange: [0, 1, 1, 0.15] });
          const shown = group.items.slice(0, 3);
          const extra = group.items.length - shown.length;
          return (
            <Animated.View key={group.label} style={{ position: 'absolute', width: 132, transform: [{ translateX: shift }], opacity: fade }}>
              <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold', fontSize: 13, textAlign: 'center', marginBottom: 6 }}>{group.label}</Text>
              <View style={{ gap: 6, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 8 }}>
                {shown.map((name) => (
                  <Text key={name} numberOfLines={1} style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 13, textAlign: 'center' }}>{name}</Text>
                ))}
                {extra > 0 ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 12, textAlign: 'center' }}>+{extra} more</Text> : null}
              </View>
            </Animated.View>
          );
        })}
      </View>
      <Animated.Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 16, opacity: progress.interpolate({ inputRange: [0.7, 1], outputRange: [0, 1] }) }}>
        Putting them together
      </Animated.Text>
    </View>
  );
}
