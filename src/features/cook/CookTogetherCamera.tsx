import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

export type CookCameraLayout = 'camera' | 'together' | 'handsfree';

const MODES: { id: CookCameraLayout; label: string; detail: string }[] = [
  { id: 'camera', label: 'Camera focus', detail: 'Large preview for the pot. Mic stays floating.' },
  { id: 'together', label: 'Cook Together', detail: 'Preview above the step and timer.' },
  { id: 'handsfree', label: 'Hands-free', detail: 'Big steps. Expand the preview when you need it.' },
];

/**
 * Layout switcher for Cook Together. Does not claim vision can read internal temperature.
 * Physical setup stays: stable stand, ~30–45° down at the pot, never over the burner.
 */
export function CookTogetherCamera({
  preview,
  step,
  timer,
  layout: controlled,
  onLayout,
}: {
  preview?: React.ReactNode;
  step?: React.ReactNode;
  timer?: React.ReactNode;
  layout?: CookCameraLayout;
  onLayout?: (layout: CookCameraLayout) => void;
}) {
  const { colors } = useTheme();
  const [local, setLocal] = useState<CookCameraLayout>('together');
  const layout = controlled || local;
  const setLayout = (next: CookCameraLayout) => {
    setLocal(next);
    onLayout?.(next);
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {MODES.map((mode) => {
          const on = layout === mode.id;
          return (
            <Pressable
              key={mode.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${mode.label}. ${mode.detail}`}
              onPress={() => setLayout(mode.id)}
              style={{
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: on ? colors.accentFill : colors.line,
                backgroundColor: on ? colors.accentSoft : colors.surface,
                maxWidth: 220,
                gap: 2,
              }}
            >
              <Text style={{ color: on ? colors.accent : colors.text, fontFamily: 'Figtree_700Bold', fontSize: 14 }}>{mode.label}</Text>
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 12, lineHeight: 16 }}>{mode.detail}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 }}>
        Use the camera to check simmering, browning, and consistency. Check internal temperature with a food thermometer. Keep the stand away from splashes and heat.
      </Text>
      {layout === 'camera' ? (
        <View style={{ gap: 10 }}>
          <View style={{ width: '100%', aspectRatio: 9 / 16, maxHeight: 480, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.surfaceSoft }}>
            {preview || <EmptyPreview />}
          </View>
          {timer}
          {step}
        </View>
      ) : null}
      {layout === 'together' ? (
        <View style={{ gap: 10 }}>
          <View style={{ width: '100%', aspectRatio: 16 / 10, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.surfaceSoft }}>
            {preview || <EmptyPreview />}
          </View>
          {timer}
          {step}
        </View>
      ) : null}
      {layout === 'handsfree' ? (
        <View style={{ gap: 10 }}>
          {step}
          {timer}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Expand camera preview"
            onPress={() => setLayout('camera')}
            style={{ minHeight: 48, borderRadius: 14, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}
          >
            <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Expand camera preview</Text>
          </Pressable>
          {preview ? (
            <View style={{ height: 120, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: colors.line }}>
              {preview}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function EmptyPreview() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Camera off</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, textAlign: 'center', lineHeight: 20 }}>
        Opt in when you host. Preview stays in-app unless OS picture-in-picture is verified.
      </Text>
    </View>
  );
}
