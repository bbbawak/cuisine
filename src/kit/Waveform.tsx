import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { useReduceMotion } from '@/kit/useReduceMotion';

const BARS = [0.35, 0.6, 0.9, 0.5, 1, 0.7, 0.4, 0.8, 0.55, 0.3, 0.65, 0.45];

// A decorative voice waveform. It moves only while the microphone is listening, and stays still with reduced motion.
export function Waveform({ active, color, height = 32 }: { active: boolean; color: string; height?: number }) {
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active || reduce) { pulse.stopAnimation(); pulse.setValue(0); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 420, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [active, reduce, pulse]);
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height }}>
      {BARS.map((level, index) => {
        const swing = index % 2 ? [1, 0.45] : [0.45, 1];
        const scaleY = pulse.interpolate({ inputRange: [0, 1], outputRange: swing });
        return <Animated.View key={index} style={{ width: 3, height: Math.max(4, height * level), borderRadius: 2, backgroundColor: color, opacity: active ? 1 : 0.35, transform: [{ scaleY: active && !reduce ? scaleY : 1 }] }} />;
      })}
    </View>
  );
}
