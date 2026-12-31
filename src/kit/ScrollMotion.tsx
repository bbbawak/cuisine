import { usePathname } from 'expo-router';
import React, { createContext, forwardRef, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { Animated, LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, Platform, ScrollView, ScrollViewProps, StyleSheet, View, ViewProps } from 'react-native';
import { useWindowDimensions } from '@/kit/appWindow';
import { STILL } from '@/kit/ScrollEffects';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { revealRange } from '../../shared/scroll-reveal';

// The phone apps' version of ScrollEffects. The browser keeps ScrollEffects, so on web these are plain views.
const NATIVE = Platform.OS !== 'web';
const ABOVE = -100000;

type Place = { top: number; scroll: number; view: number; content: number };
type Scene = { scroll: Animated.Value; measure: (node: View, done: (place: Place) => void) => void; watch: (check: () => void) => () => void };
const SceneContext = createContext<Scene | null>(null);

export const MotionScroll = forwardRef<ScrollView, ScrollViewProps>(function MotionScroll(props, outer) {
  return NATIVE ? <PhoneScroll {...props} outer={outer} /> : <ScrollView ref={outer} {...props} />;
});

function PhoneScroll({ outer, children, onLayout, onContentSizeChange, ...props }: ScrollViewProps & { outer: React.ForwardedRef<ScrollView> }) {
  const reduce = useReduceMotion();
  const path = usePathname();
  const still = reduce || STILL.test(path);
  const scroll = useRef(new Animated.Value(0)).current;
  const area = useRef<ScrollView | null>(null);
  const size = useRef({ scroll: 0, view: 0, content: 0 }).current;
  const checks = useRef(new Set<() => void>()).current;
  const checkAll = useCallback(() => checks.forEach((check) => check()), [checks]);
  const scene = useMemo<Scene>(() => ({
    scroll,
    measure: (node, done) => {
      const page = area.current?.getInnerViewNode?.();
      if (page) node.measureLayout(page, (_x, top) => done({ top, ...size }), () => undefined);
    },
    watch: (check) => { checks.add(check); return () => { checks.delete(check); }; },
  }), [checks, scroll, size]);
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], {
    useNativeDriver: true,
    listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => { size.scroll = event.nativeEvent.contentOffset.y; },
  }), [scroll, size]);
  const setArea = useCallback((node: ScrollView | null) => {
    area.current = node;
    if (typeof outer === 'function') outer(node);
    else if (outer) outer.current = node;
  }, [outer]);
  return (
    <SceneContext.Provider value={still ? null : scene}>
      <Animated.ScrollView
        {...props}
        ref={setArea as never}
        scrollEventThrottle={16}
        onScroll={onScroll}
        onLayout={(event: LayoutChangeEvent) => { size.view = event.nativeEvent.layout.height; checkAll(); onLayout?.(event); }}
        onContentSizeChange={(width: number, height: number) => { size.content = height; checkAll(); onContentSizeChange?.(width, height); }}
      >
        {revealChildren(children)}
      </Animated.ScrollView>
    </SceneContext.Provider>
  );
}

// Keeps a view's distance from the top of the page up to date as the page loads and grows.
function usePlace(onPlace: (place: Place) => void) {
  const scene = useContext(SceneContext);
  const node = useRef<View | null>(null);
  const latest = useRef(onPlace);
  latest.current = onPlace;
  const check = useCallback(() => { if (node.current) scene?.measure(node.current, (place) => latest.current(place)); }, [scene]);
  useEffect(() => {
    if (!scene) return undefined;
    check();
    return scene.watch(check);
  }, [check, scene]);
  return { scene, node, check };
}

// A block that fades and rises into place, tied to the finger, as it comes up from the bottom of the screen.
export function RevealView(props: ViewProps) {
  return NATIVE ? <PhoneReveal {...props} /> : <View {...props} />;
}

function PhoneReveal({ style, onLayout, children, ...props }: ViewProps) {
  const start = useRef(new Animated.Value(ABOVE)).current;
  const distance = useRef(new Animated.Value(1)).current;
  const { scene, node, check } = usePlace((place) => {
    const range = revealRange(place);
    start.setValue(range ? range.start : ABOVE);
    distance.setValue(range ? range.distance : 1);
  });
  const motion = useMemo(() => {
    if (!scene) return null;
    const shown = Animated.divide(Animated.subtract(scene.scroll, start), distance);
    const between = (from: number, to: number) => shown.interpolate({ inputRange: [0, 1], outputRange: [from, to], extrapolate: 'clamp' });
    // It starts faint, not invisible, so screen readers can always reach it.
    return { opacity: between(0.12, 1), transform: [{ translateY: between(64, 0) }, { scale: between(0.96, 1) }] };
  }, [distance, scene, start]);
  return <Animated.View {...props} ref={node} collapsable={false} style={[style, motion]} onLayout={(event: LayoutChangeEvent) => { check(); onLayout?.(event); }}>{children}</Animated.View>;
}

// Turns the plain blocks written directly on a page into revealing ones, without adding a wrapper around any of them.
// Blocks that position or move themselves are left alone.
export function revealChildren(children: React.ReactNode): React.ReactNode {
  if (!NATIVE) return children;
  return React.Children.map(children, (child) => {
    if (!React.isValidElement<ViewProps>(child)) return child;
    if (child.type === React.Fragment) return <React.Fragment key={child.key}>{revealChildren(child.props.children)}</React.Fragment>;
    if (child.type !== View || (child as { ref?: unknown }).ref) return child;
    const style = StyleSheet.flatten(child.props.style) || {};
    if (style.transform || style.opacity !== undefined || style.position === 'absolute' || style.flex) return child;
    return <PhoneReveal key={child.key} {...child.props} />;
  });
}

// One photo in a hand of cards. The hand opens over the first half screen of scrolling.
export function FanView({ place, style, children }: { place: number; style?: ViewProps['style']; children: React.ReactNode }) {
  return NATIVE ? <PhoneFan place={place} style={style}>{children}</PhoneFan> : <View {...({ dataSet: { fan: String(place) } } as object)} style={style}>{children}</View>;
}

function PhoneFan({ place, style, children }: { place: number; style?: ViewProps['style']; children: React.ReactNode }) {
  const scene = useContext(SceneContext);
  const { height } = useWindowDimensions();
  const motion = useMemo(() => {
    if (!scene) return null;
    const inputRange = [0, Math.max(1, height * 0.5)];
    const open = (to: number) => scene.scroll.interpolate({ inputRange, outputRange: [0, to], extrapolate: 'clamp' });
    const turn = scene.scroll.interpolate({ inputRange, outputRange: ['0deg', String(place * 7) + 'deg'], extrapolate: 'clamp' });
    return { transform: [{ translateX: open(place * 18) }, { translateY: open(Math.abs(place) * 14) }, { rotate: turn }] };
  }, [height, place, scene]);
  return <Animated.View style={[style, motion]}>{children}</Animated.View>;
}

// A photo that settles from slightly large to its real size as it moves up the screen.
export function ZoomView({ style, children }: { style?: ViewProps['style']; children: React.ReactNode }) {
  return NATIVE ? <PhoneZoom style={style}>{children}</PhoneZoom> : <View {...({ dataSet: { zoom: 'true' } } as object)} style={style}>{children}</View>;
}

function PhoneZoom({ style, children }: { style?: ViewProps['style']; children: React.ReactNode }) {
  const top = useRef(new Animated.Value(ABOVE)).current;
  const { height } = useWindowDimensions();
  const { scene, node, check } = usePlace((place) => top.setValue(place.top));
  const motion = useMemo(() => scene && {
    transform: [{ scale: Animated.subtract(top, scene.scroll).interpolate({ inputRange: [0, Math.max(1, height)], outputRange: [1, 1.16], extrapolate: 'clamp' }) }],
  }, [height, scene, top]);
  return <Animated.View ref={node} collapsable={false} onLayout={check} style={[style, motion]}>{children}</Animated.View>;
}
