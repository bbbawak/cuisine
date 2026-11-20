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
import { Icon, IconName as CuisineIcon } from '@/kit/Icon';
import { usePress } from '@/kit/Motion';
import { useTheme } from '@/theme/ThemeProvider';
import { size } from '@/theme/tokens';
import { type } from '@/theme/typography';

type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive';

type ButtonProps = Omit<PressableProps, 'style'> & {
  label: string;
  variant?: Variant;
  loading?: boolean;
  icon?: CuisineIcon;
  compact?: boolean;
  fill?: boolean;
};

export function Button({
  label,
  variant = 'primary',
  loading = false,
  disabled,
  onPress,
  icon,
  compact = false,
  fill = true,
  ...rest
}: ButtonProps) {
  const { colors } = useTheme();
  const press = usePress();
  const off = disabled || loading;
  const background =
    variant === 'primary'
      ? colors.accentFill
      : variant === 'destructive'
        ? colors.error
        : variant === 'ghost'
          ? colors.surfaceSoft
          : 'transparent';
  const color =
    variant === 'primary' || variant === 'destructive'
      ? colors.onAccent
      : colors.text;
  const border = variant === 'secondary' ? colors.line : 'transparent';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(off), busy: loading }}
      disabled={off}
      style={{ width: fill ? '100%' : undefined, alignSelf: fill ? 'stretch' : 'flex-start' }}
      {...rest}
      onPress={(event) => press.onPress(event, onPress)}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
    >
      <Animated.View
        style={[
          styles.button,
          compact ? styles.buttonCompact : null,
          press.style,
          {
            backgroundColor: off && variant === 'primary' ? colors.skeleton : background,
            borderWidth: variant === 'secondary' ? 1 : 0,
            borderColor: border,
            opacity: off && variant !== 'primary' ? 0.55 : 1,
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator color={color} />
        ) : (
          <>
            {icon ? <Icon name={icon} size={16} color={off ? colors.textMuted : color} /> : null}
            <Text style={[type.meta, { color: off ? colors.textMuted : color, fontSize: compact ? 14 : 16 }]}>{label}</Text>
          </>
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
    minHeight: size.button,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 22,
  },
  buttonCompact: {
    minHeight: 40,
    paddingHorizontal: 16,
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
