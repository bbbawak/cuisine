import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from '@/kit/Icon';
import { useReduceMotion } from '@/kit/useReduceMotion';

const palettes: Record<string, [string, string, string, string]> = {
  idle: ['#FFF8F0','#E4D5CC','#AA9397','#51454B'],
  listening: ['#FFFFFF','#EADBCD','#C0A397','#69514E'],
  thinking: ['#FFF3E5','#ECD2BC','#B99A8E','#614D47'],
  speaking: ['#F9F6F2','#DFDCD7','#A9A2AC','#55505B'],
  connecting: ['#F6F2EE','#DED4CF','#A79B9D','#53494C'],
};

export function IntelligenceSphere({ phase, size = 80 }: { phase: string; size?: number }) {
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(0)).current;
  const active = ['listening', 'thinking', 'speaking', 'connecting'].includes(phase);
  const duration = phase === 'speaking' ? 840 : phase === 'thinking' ? 1450 : active ? 1900 : 4200;
  useEffect(() => {
    pulse.stopAnimation();
    if (reduce || (!active && size <= 56)) { pulse.setValue(0); return undefined; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
      Animated.timing(pulse, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [duration, reduce, pulse, active, size]);
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, active ? 1.065 : 1.025] });
  const haloScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.96, active ? 1.12 : 1.03] });
  const haloOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.26, active ? 0.56 : 0.38] });
  const turn = pulse.interpolate({ inputRange: [0, 1], outputRange: ['-18deg', '22deg'] });
  const inverse = pulse.interpolate({ inputRange: [0, 1], outputRange: ['24deg', '-12deg'] });
  const palette = palettes[phase] || palettes.idle;
  return <View accessible={false} pointerEvents="none" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <Animated.View style={[StyleSheet.absoluteFillObject, { borderRadius: size / 2, borderWidth: 1, borderColor: '#D8C8BF', opacity: reduce ? 0.32 : haloOpacity, transform: [{ scale: reduce ? 1 : haloScale }] }]} />
    <View style={{ width: size * 0.92, height: size * 0.92, borderRadius: size, backgroundColor: 'rgba(184,162,153,0.14)', alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ width: size * 0.80, height: size * 0.80, borderRadius: size, backgroundColor: '#8F7778', transform: [{ scale: reduce ? 1 : scale }] }}>
        <LinearGradient colors={palette} start={{ x: 0.14, y: 0.02 }} end={{ x: 0.95, y: 1 }} style={{ flex: 1, borderRadius: size, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          <LinearGradient colors={['rgba(255,255,255,0.46)', 'rgba(255,255,255,0.02)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFillObject, { borderRadius: size }]} />
          <Animated.View style={{ position: 'absolute', width: size * 0.84, height: size * 0.44, borderRadius: size, borderWidth: 1, borderColor: 'rgba(252,246,240,0.55)', transform: [{ rotate: reduce ? '-18deg' : turn }] }} />
          <Animated.View style={{ position: 'absolute', width: size * 0.48, height: size * 0.82, borderRadius: size, borderWidth: 1, borderColor: 'rgba(245,238,230,0.34)', transform: [{ rotate: reduce ? '24deg' : inverse }] }} />
          <View style={{ position: 'absolute', width: size * 0.58, height: size * 0.58, borderRadius: size, borderWidth: 1, borderColor: 'rgba(245,238,230,0.26)' }} />
          <View style={{ width: size * 0.40, height: size * 0.40, borderRadius: size, backgroundColor: 'rgba(245,238,230,0.80)', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={phase === 'thinking' ? 'sparkle' : phase === 'speaking' ? 'sound' : 'mic'} color="#3E3030" size={size * 0.23} strokeWidth={1.7} />
          </View>
        </LinearGradient>
      </Animated.View>
    </View>
  </View>;
}
