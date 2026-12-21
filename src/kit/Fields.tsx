import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, size } from '@/theme/tokens';
import { type } from '@/theme/typography';

export function SearchField({
  value,
  onChangeText,
  placeholder,
  onClear,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  onClear?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.field, { backgroundColor: colors.surfaceSoft }]}>
      <Ionicons name="search" size={size.icon} color={colors.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={[type.body, styles.input, { color: colors.text }]}
        accessibilityLabel={placeholder}
      />
      {value.length > 0 ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={onClear ?? (() => onChangeText(''))}>
          <Ionicons name="close" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function TextField({
  label,
  value,
  onChangeText,
  error,
  placeholder,
  secure = false,
  autoComplete,
  keyboardType,
  editable = true,
  onSubmitEditing,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  placeholder?: string;
  secure?: boolean;
  autoComplete?: React.ComponentProps<typeof TextInput>['autoComplete'];
  keyboardType?: React.ComponentProps<typeof TextInput>['keyboardType'];
  editable?: boolean;
  onSubmitEditing?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[type.meta, { color: colors.textMuted }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        secureTextEntry={secure}
        autoComplete={autoComplete}
        autoCapitalize={autoComplete ? 'none' : undefined}
        keyboardType={keyboardType}
        editable={editable}
        onSubmitEditing={onSubmitEditing}
        returnKeyType={onSubmitEditing ? 'go' : undefined}
        accessibilityLabel={label}
        style={[
          styles.field,
          type.body,
          { backgroundColor: colors.surfaceSoft, color: colors.text },
        ]}
      />
      {error ? <Text style={[type.meta, { color: colors.error }]}>{error}</Text> : null}
    </View>
  );
}

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 14,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stepper, { backgroundColor: colors.surfaceSoft }]} accessibilityLabel={label}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Decrease ${label}`}
        disabled={value <= min}
        onPress={() => onChange(Math.max(min, value - 1))}
        style={styles.stepHit}
      >
        <Ionicons name="remove" size={20} color={value <= min ? colors.textMuted : colors.text} />
      </Pressable>
      <Text style={[type.body, { color: colors.text, fontFamily: 'Figtree_600SemiBold' }]}>{value}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Increase ${label}`}
        disabled={value >= max}
        onPress={() => onChange(Math.min(max, value + 1))}
        style={styles.stepHit}
      >
        <Ionicons name="add" size={20} color={value >= max ? colors.textMuted : colors.text} />
      </Pressable>
    </View>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityLabel={label} style={[styles.segment, { backgroundColor: colors.surfaceSoft }]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityLabel={selected ? `${option.label}, selected` : option.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.segmentItem, selected && { backgroundColor: colors.surface }]}
          >
            <Text style={[type.meta, { color: selected ? colors.text : colors.textMuted }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: size.touch,
    borderRadius: radius.input,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 10,
  },
  stepper: {
    height: size.touch,
    borderRadius: radius.input,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  stepHit: {
    width: size.touch,
    height: size.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: {
    flexDirection: 'row',
    borderRadius: radius.input,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    minHeight: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
