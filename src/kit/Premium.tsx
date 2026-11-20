import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Icon, IconName } from '@/kit/Icon';
import { usePress } from '@/kit/Motion';
import { useReduceMotion } from '@/kit/useReduceMotion';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, radius, size } from '@/theme/tokens';

// Premium interaction primitives matching the Cuisine UI Components concept:
// pill tabs, primary/secondary/icon buttons, honest loading feedback.

type TabItem<T extends string> = { value: T; label: string; detail?: string };

export function PremiumTabs<T extends string>({
  value,
  onChange,
  options,
  showDetail = true,
}: {
  value: T;
  onChange: (value: T) => void;
  options: TabItem<T>[];
  showDetail?: boolean;
}) {
  const { colors } = useTheme();
  const active = options.find((item) => item.value === value) || options[0];
  return (
    <View style={{ gap: 14 }}>
      <View style={[styles.tabRow, { backgroundColor: colors.surfaceSoft }]} accessibilityRole="tablist">
        {options.map((item) => {
          const on = item.value === value;
          return (
            <Pressable
              key={item.value}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={item.label}
              onPress={() => onChange(item.value)}
              style={[styles.tab, on ? { backgroundColor: colors.surface, shadowOpacity: 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } } : null]}
            >
              <Text style={{ color: on ? colors.text : colors.textMuted, fontFamily: on ? 'Figtree_700Bold' : 'Figtree_500Medium', fontSize: 14 }}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {showDetail && active ? (
        <View style={{ gap: 4 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 28, letterSpacing: -0.6 }}>{active.label}</Text>
          {active.detail ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>{active.detail}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

type ActionVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  compact = false,
}: {
  label: string;
  onPress?: () => void;
  variant?: ActionVariant;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const press = usePress();
  const off = disabled || loading;
  const fill =
    variant === 'primary' ? colors.accentFill
      : variant === 'destructive' ? colors.error
        : variant === 'secondary' ? 'transparent'
          : colors.surfaceSoft;
  const ink =
    variant === 'primary' || variant === 'destructive' ? colors.onAccent
      : colors.text;
  const border = variant === 'secondary' ? colors.line : 'transparent';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, busy: loading }}
      disabled={off}
      onPress={(event) => press.onPress(event, onPress)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View
        style={[
          styles.action,
          press.style,
          compact ? styles.actionCompact : null,
          {
            backgroundColor: off && variant === 'primary' ? colors.skeleton : fill,
            borderColor: border,
            borderWidth: variant === 'secondary' ? 1 : 0,
            opacity: off && variant !== 'primary' ? 0.55 : 1,
          },
        ]}
      >
        {loading ? <ActivityIndicator color={ink} /> : null}
        {!loading && icon ? <Icon name={icon} size={16} color={ink} /> : null}
        {!loading ? <Text style={{ color: ink, fontFamily: 'Figtree_700Bold', fontSize: compact ? 13 : 15 }}>{label}</Text> : null}
      </Animated.View>
    </Pressable>
  );
}

export function SoftIconButton({
  icon,
  label,
  onPress,
  active = false,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  active?: boolean;
}) {
  const { colors } = useTheme();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={(event) => {
        // Keep card parents from also navigating when save is tapped.
        const webEvent = event as { stopPropagation?: () => void };
        webEvent.stopPropagation?.();
        press.onPress(event, onPress);
      }}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[styles.softIcon, press.style, { backgroundColor: active ? colors.accentSoft : colors.surfaceSoft }]}>
        <Icon name={icon} size={18} color={active ? colors.accent : colors.text} />
      </Animated.View>
    </Pressable>
  );
}

export function FindingLoader({
  label = 'Finding something delicious…',
  progress,
  stage,
  stages,
}: {
  label?: string;
  progress?: number;
  stage?: string;
  stages?: string[];
}) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const spin = useRef(new Animated.Value(0)).current;
  const known = typeof progress === 'number' && Number.isFinite(progress);
  const width = known ? Math.max(0.04, Math.min(1, progress)) : 0.42;

  useEffect(() => {
    if (reduce || known) return undefined;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [known, reduce, spin]);

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <View style={[styles.loader, { backgroundColor: colors.surface, borderColor: colors.line }]} accessibilityRole="progressbar" accessibilityLabel={label}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Animated.View style={{ transform: [{ rotate: reduce || known ? '0deg' : rotate }] }}>
          <ActivityIndicator color={colors.accent} />
        </Animated.View>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 15, flex: 1 }}>{label}</Text>
      </View>
      <View style={[styles.track, { backgroundColor: colors.surfaceSoft }]}>
        <View style={[styles.fill, { width: `${Math.round(width * 100)}%`, backgroundColor: colors.accentFill }]} />
      </View>
      {stages?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {stages.map((name) => {
            const on = stage === name;
            return (
              <View key={name} style={[styles.stage, { backgroundColor: on ? colors.surfaceSoft : 'transparent' }]}>
                <Text style={{ color: on ? colors.text : colors.textMuted, fontFamily: on ? 'Figtree_700Bold' : 'Figtree_500Medium', fontSize: 13 }}>{name}</Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

export type ChefVoiceState = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'paused' | 'muted' | 'error' | 'disconnected';

const CHEF_LABEL: Record<ChefVoiceState, string> = {
  idle: 'Ready when you are',
  connecting: 'Connecting…',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Speaking',
  paused: 'Paused',
  muted: 'Muted',
  error: 'Something went wrong',
  disconnected: 'Disconnected',
};

// Expanded Cuisine Chef sheet: dish context, invitation line, waveform, mic controls.
export function ChefCompanion({
  title,
  line,
  state = 'idle',
  onClose,
  onMic,
  onPause,
  onMute,
  micOn = false,
  image,
}: {
  title: string;
  line: string;
  state?: ChefVoiceState;
  onClose?: () => void;
  onMic?: () => void;
  onPause?: () => void;
  onMute?: () => void;
  micOn?: boolean;
  image?: string | null;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.companion, { backgroundColor: colors.surface, borderColor: colors.line }]} accessibilityLabel="Chloe">
      <View style={styles.companionHead}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <View style={[styles.companionMark, { backgroundColor: colors.accentSoft }]}>
            <Icon name="hat" size={18} color={colors.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Chloe</Text>
            <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 12 }}>Talk · Show · Cook together</Text>
          </View>
        </View>
        {onClose ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Close Chloe" onPress={onClose} style={styles.companionIcon}>
            <Text style={{ color: colors.textMuted, fontSize: 22, lineHeight: 24 }}>×</Text>
          </Pressable>
        ) : null}
      </View>
      {image ? (
        <View style={[styles.companionPhoto, { backgroundColor: colors.surfaceSoft }]}>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 12 }}>Cooking with Cuisine</Text>
        </View>
      ) : null}
      <View style={{ gap: 8, paddingHorizontal: 16, paddingTop: image ? 0 : 4 }}>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 11, letterSpacing: 1.1, textTransform: 'uppercase' }}>Cooking with Cuisine</Text>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 28, letterSpacing: -0.5 }}>Let&apos;s make {title}.</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>{line}</Text>
      </View>
      <View style={{ paddingHorizontal: 16, paddingVertical: 16 }}>
        <ChefVoiceMeter state={state} />
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, textAlign: 'center', marginTop: 8 }}>
          Speak naturally. You can interrupt anytime.
        </Text>
      </View>
      <View style={[styles.companionTools, { borderTopColor: colors.line }]}>
        <SoftIconButton icon="chat" label="Type instead" onPress={onMute} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={micOn ? 'Turn microphone off' : 'Turn microphone on'}
          accessibilityState={{ selected: micOn }}
          onPress={onMic}
          style={[styles.micBig, { backgroundColor: micOn ? colors.accentFill : colors.surfaceSoft }]}
        >
          <Icon name="mic" size={22} color={micOn ? colors.onAccent : colors.text} />
        </Pressable>
        <SoftIconButton icon="pause" label="Pause" onPress={onPause} />
        <SoftIconButton icon="sound" label="Mute speech" onPress={onMute} />
      </View>
    </View>
  );
}

export function ChefVoiceMeter({ state = 'idle', compact = false }: { state?: ChefVoiceState; compact?: boolean }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const pulse = useRef(new Animated.Value(0.35)).current;
  const live = state === 'listening' || state === 'speaking' || state === 'thinking';

  useEffect(() => {
    if (reduce || !live) {
      pulse.setValue(0.35);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: motion.tab, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.35, duration: motion.tab, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [live, pulse, reduce]);

  const bars = compact ? [0.45, 0.8, 0.55, 0.9, 0.5] : [0.35, 0.55, 0.8, 0.95, 0.7, 0.85, 0.5, 0.65];
  const tone = state === 'error' ? colors.error : state === 'speaking' ? colors.orange : colors.accent;

  return (
    <View style={{ alignItems: 'center', gap: 10 }} accessibilityLiveRegion="polite">
      <View style={[styles.wave, compact ? styles.waveCompact : null]}>
        {bars.map((height, index) => (
          <Animated.View
            key={index}
            style={{
              width: compact ? 3 : 4,
              height: (compact ? 18 : 28) * height,
              borderRadius: 999,
              backgroundColor: tone,
              opacity: live ? pulse : 0.35,
              transform: [{ scaleY: live ? pulse : 1 }],
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 3, height: 14, borderRadius: 2, backgroundColor: live ? colors.success : colors.line }} />
        <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: compact ? 13 : 14 }}>{CHEF_LABEL[state]}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabRow: { flexDirection: 'row', padding: 4, borderRadius: 999, gap: 2, alignSelf: 'flex-start' },
  tab: { minHeight: 40, paddingHorizontal: 16, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  action: {
    minHeight: size.button,
    borderRadius: 999,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionCompact: { minHeight: 40, paddingHorizontal: 14 },
  softIcon: {
    width: size.touch,
    height: size.touch,
    borderRadius: size.touch / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loader: { borderWidth: 1, borderRadius: radius.card, padding: 16, gap: 12 },
  track: { height: 6, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },
  stage: { minHeight: 32, paddingHorizontal: 12, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36 },
  waveCompact: { minHeight: 22, gap: 3 },
  companion: { borderWidth: 1, borderRadius: radius.card, overflow: 'hidden', gap: 0 },
  companionHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
  companionMark: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  companionIcon: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  companionPhoto: { height: 160, marginHorizontal: 16, marginBottom: 12, borderRadius: radius.card, alignItems: 'center', justifyContent: 'center' },
  companionTools: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingVertical: 12, paddingHorizontal: 16, borderTopWidth: 1, gap: 8 },
  micBig: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
});
