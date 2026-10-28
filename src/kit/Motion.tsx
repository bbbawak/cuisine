import React, { useEffect, useRef } from 'react';
import { Animated, GestureResponderEvent, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { useReduceMotion } from '@/features/menu/GatherFoods';
import { playClick } from '@/kit/click';

export function usePress() {
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  const motion = (to: number, duration: number) => {
    Animated.timing(scale, { toValue: to, duration, useNativeDriver: false }).start();
  };
  return {
    style: { transform: [{ scale }] as const },
    onPressIn: () => {
      if (!reduce) motion(0.97, 80);
    },
    onPressOut: () => motion(1, 140),
    onPress: (event: GestureResponderEvent, next?: ((event: GestureResponderEvent) => void) | null) => {
      playClick();
      next?.(event);
    },
  };
}

export function Rise({ index = 0, children }: { index?: number; children: React.ReactNode }) {
  const reduce = useReduceMotion();
  const value = useRef(new Animated.Value(reduce ? 1 : 0)).current;

  useEffect(() => {
    if (reduce) {
      value.setValue(1);
      return undefined;
    }
    const motion = Animated.timing(value, {
      toValue: 1,
      duration: 220,
      delay: Math.min(index, 5) * 45,
      useNativeDriver: false,
    });
    motion.start();
    return () => motion.stop();
  }, [index, reduce, value]);

  return (
    <Animated.View
      style={{
        opacity: value,
        transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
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
