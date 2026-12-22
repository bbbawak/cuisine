import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from '@/kit/Icon';
import { useReduceMotion } from '@/kit/useReduceMotion';

const palettes: Record<string, [string, string, string, string]> = {
  idle: ['#F8FFE7', '#BCE8BA', '#4C8C76', '#12392E'],
  listening: ['#F3FFE5', '#A9F1BC', '#4B9E83', '#153A2D'],
  thinking: ['#FFF0C2', '#E3C48B', '#78947B', '#233E32'],
  speaking: ['#F1FDEB', '#B2EAE2', '#469891', '#163B39'],
  connecting: ['#F2F5E8', '#B6D5BF', '#5D8A79', '#223D32'],
};

export function IntelligenceSphere({ phase, size = 80 }: { phase: string; size?: number }) {
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(0)).current;
  const active = ['listening', 'thinking', 'speaking', 'connecting'].includes(phase);
  const duration = phase === 'speaking' ? 840 : phase === 'thinking' ? 1450 : active ? 1900 : 4200;
  useEffect(() => {
    pulse.stopAnimation();
    if (reduce) { pulse.setValue(0); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
      Animated.timing(pulse, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
    ]), { resetBeforeIteration: false });
    loop.start();
    return () => loop.stop();
  }, [duration, reduce, pulse]);
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, active ? 1.065 : 1.025] });
  const haloScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.96, active ? 1.12 : 1.03] });
  const haloOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.26, active ? 0.56 : 0.38] });
  const turn = pulse.interpolate({ inputRange: [0, 1], outputRange: ['-18deg', '22deg'] });
  const inverse = pulse.interpolate({ inputRange: [0, 1], outputRange: ['24deg', '-12deg'] });
  const palette = palettes[phase] || palettes.idle;
  return <View accessible={false} pointerEvents="none" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Animated.View style={[StyleSheet.absoluteFillObject, { borderRadius: size / 2, borderWidth: 1, borderColor: '#A8E3B6', opacity: reduce ? 0.32 : haloOpacity, transform: [{ scale: reduce ? 1 : haloScale }] }]} />
    <View style={{ width: size * 0.92, height: size * 0.92, borderRadius: size, backgroundColor: 'rgba(149,205,171,0.12)', alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ width: size * 0.80, height: size * 0.80, borderRadius: size, backgroundColor: '#2D735C', transform: [{ scale: reduce ? 1 : scale }] }}>
        <LinearGradient colors={palette} start={{ x: 0.14, y: 0.02 }} end={{ x: 0.95, y: 1 }} style={{ flex: 1, borderRadius: size, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          <LinearGradient colors={['rgba(255,255,255,0.46)', 'rgba(255,255,255,0.02)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFillObject, { borderRadius: size }]} />
          <Animated.View style={{ position: 'absolute', width: size * 0.84, height: size * 0.44, borderRadius: size, borderWidth: 1, borderColor: 'rgba(249,255,235,0.58)', transform: [{ rotate: reduce ? '-18deg' : turn }] }} />
          <Animated.View style={{ position: 'absolute', width: size * 0.48, height: size * 0.82, borderRadius: size, borderWidth: 1, borderColor: 'rgba(235,255,239,0.38)', transform: [{ rotate: reduce ? '24deg' : inverse }] }} />
          <View style={{ position: 'absolute', width: size * 0.58, height: size * 0.58, borderRadius: size, borderWidth: 1, borderColor: 'rgba(241,255,239,0.25)' }} />
          <View style={{ width: size * 0.40, height: size * 0.40, borderRadius: size, backgroundColor: 'rgba(231,253,222,0.88)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={phase === 'thinking' ? 'sparkle' : phase === 'speaking' ? 'sound' : 'mic'} color="#13382B" size={size * 0.23} strokeWidth={1.7} />
          </View>
        </LinearGradient>
      </Animated.View>
    </View>
  </View>;
}
