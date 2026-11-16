import React, { useEffect, useRef } from 'react';
import { Animated, Easing, GestureResponderEvent, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { playClick } from '@/kit/click';
import { motion as motionTokens } from '@/theme/tokens';

export function usePress() {
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const motion = (to: number, duration: number) => {
    Animated.timing(scale, { toValue: to, duration, useNativeDriver: true }).start();
  };
  return {
    style: { transform: [{ scale }] },
    onPressIn: () => {
      if (!reduce) motion(0.98, 90);
    },
    onPressOut: () => {
      if (reduce) scale.setValue(1);
      else motion(1, motionTokens.micro);
    },
    onPress: (event: GestureResponderEvent, next?: ((event: GestureResponderEvent) => void) | null) => {
      playClick();
      next?.(event);
    },
  };
}

export function Rise({ index = 0, children }: { index?: number; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const shift = useRef(new Animated.Value(reduce ? 0 : 6)).current;
  void index;

  useEffect(() => {
    if (reduce) return undefined;
    const motion = Animated.timing(shift, {
      toValue: 0,
      duration: 160,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    motion.start();
    return () => motion.stop();
  }, [reduce, shift]);

  return <Animated.View style={{ transform: [{ translateY: shift }] }}>{children}</Animated.View>;
}

type TapProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

export function Tap({ style, children, onPress, onPressIn, onPressOut, ...rest }: TapProps) {
  const press = usePress();

  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      style={style}
      onPress={(event) => press.onPress(event, onPress)}
      onPressIn={(event) => {
        press.onPressIn();
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        press.onPressOut();
        onPressOut?.(event);
      }}
    >
      <Animated.View style={[press.style, { width: '100%' }]}>{children}</Animated.View>
    </Pressable>
  );
}
