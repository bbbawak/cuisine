import React, { useEffect, useRef } from 'react';
import { Animated, Easing, GestureResponderEvent, Platform, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { RevealView } from '@/kit/ScrollMotion';
import { playClick } from '@/kit/click';
import { motion as motionTokens } from '@/theme/tokens';

export function usePress() {
  const reduce = useReduceMotion();
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => { if (reduce) { scale.stopAnimation(); scale.setValue(1); } return () => scale.stopAnimation(); }, [reduce, scale]);
  const motion = (to: number, duration: number) => {
    Animated.timing(scale, { toValue: to, duration, easing: Easing.bezier(0.16, 1, 0.3, 1), useNativeDriver: true, isInteraction: false }).start();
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
  const shift = useRef(new Animated.Value(reduce ? 0 : 28)).current;
  // Do not hide content on navigation; a subtle rise keeps the page legible immediately.
  const fade = useRef(new Animated.Value(reduce ? 1 : 0.2)).current;

  useEffect(() => {
    if (reduce) {
      shift.setValue(0);
      fade.setValue(1);
      return undefined;
    }
    const delay = Math.min(Math.max(0, index), 4) * 70;
    const motion = Animated.parallel([
      Animated.timing(shift, {
        toValue: 0,
        duration: motionTokens.card,
        delay,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
        useNativeDriver: true, isInteraction: false,
      }),
      Animated.timing(fade, {
        toValue: 1,
        duration: motionTokens.card,
        delay,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
        useNativeDriver: true, isInteraction: false,
      }),
    ]);
    motion.start();
    return () => motion.stop();
  }, [fade, index, reduce, shift]);

  const block = (
    <Animated.View style={{ opacity: fade, transform: [{ translateY: shift }] }}>
      {children}
    </Animated.View>
  );
  // On phones a block that starts below the screen also rises as it is scrolled to.
  return Platform.OS === 'web' ? block : <RevealView>{block}</RevealView>;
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


export function usePageArrival(path: string) {
  const reduce = useReduceMotion();
  const position = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    position.stopAnimation(); opacity.stopAnimation();
    if (reduce) { position.setValue(0); opacity.setValue(1); return; }
    position.setValue(20); opacity.setValue(0.4);
    const arrival = Animated.parallel([
      Animated.timing(position,{toValue:0,duration:560,easing:Easing.bezier(0.16, 1, 0.3, 1),useNativeDriver:true,isInteraction:false}),
      Animated.timing(opacity,{toValue:1,duration:420,easing:Easing.bezier(0.16, 1, 0.3, 1),useNativeDriver:true,isInteraction:false}),
    ]);
    arrival.start();
    return () => arrival.stop();
  },[path,reduce,position,opacity]);
  return {opacity,transform:[{translateY:position}]};
}
