import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  PressableProps,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { usePress } from '@/kit/Motion';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, size } from '@/theme/tokens';
import { type } from '@/theme/typography';

type Variant = 'primary' | 'secondary' | 'destructive';

type ButtonProps = Omit<PressableProps, 'style'> & {
  label: string;
  variant?: Variant;
  loading?: boolean;
};

export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled,
  onPress,
  ...rest
}: ButtonProps) {
  const { colors, scheme } = useTheme();
  const press = usePress();
  const off = disabled || loading;
  const background =
    variant === 'primary'
      ? colors.accentFill
      : variant === 'destructive'
        ? '#9E2F2A'
        : colors.surface;
  const color = variant === 'secondary' ? colors.text : variant === 'primary' ? colors.onAccent : colors.onAccent;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(off), busy: loading }}
      disabled={off}
      style={{ width: '100%' }}
      {...rest}
      onPress={(event) => press.onPress(event, onPress)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View
        style={[
          styles.button,
          press.style,
          {
            backgroundColor: off ? colors.skeleton : background,
            borderWidth: variant === 'secondary' ? 1 : 0,
            borderColor: colors.line,
            opacity: off ? 0.7 : 1,
            shadowColor: variant === 'primary' && !off && scheme === 'light' ? colors.accentFill : 'transparent',
            shadowOpacity: variant === 'primary' && !off && scheme === 'light' ? 0.16 : 0,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 6 },
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator color={variant === 'secondary' ? colors.text : colors.onAccent} />
        ) : (
          <Text style={[type.meta, { color: off ? colors.textMuted : color, fontSize: 16 }]}>{label}</Text>
        )}
      </Animated.View>
    </Pressable>
  );
}

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function IconButton({
  icon,
  label,
  onPress,
  disabled,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const press = usePress();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={(event) => press.onPress(event, onPress)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View style={[styles.iconButton, press.style, { backgroundColor: colors.surfaceSoft, opacity: disabled ? 0.5 : 1 }]}>
        <Ionicons name={icon} size={size.icon} color={disabled ? colors.textMuted : colors.text} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: size.button,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  iconButton: {
    width: size.touch,
    height: size.touch,
    borderRadius: size.touch / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export function UnavailableButton({ label = 'Not available yet' }: { label?: string }) {
  return <Button label={label} disabled />;
}

export function IconRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 10 }}>{children}</View>;
}
