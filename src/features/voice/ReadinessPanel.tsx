import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { checkReading, type Assessment, type Criteria } from '../../../shared/readiness';

// What this step needs before it counts as ready, what the cook has reported so far, and the one question that is still open.
// Everything here is the cook's own report. The panel never claims Chef saw, tasted or measured anything.

export type ReadinessPanelProps = {
  criteria: Criteria | null;
  assessment: Assessment | null;
  onAnswer: (checkId: string, optionId: string) => void;
  onTemperature: (value: number, unit: 'C' | 'F') => void;
};

export function ReadinessPanel({ criteria, assessment, onAnswer, onTemperature }: ReadinessPanelProps) {
  const { colors } = useTheme();
  const [reading, setReading] = useState('');
  const [unit, setUnit] = useState<'C' | 'F' | ''>('');
  const [problem, setProblem] = useState('');
  if (!criteria || !assessment || (!criteria.checks.length && !criteria.measured)) return null;

  const tone = assessment.verdict === 'ready' ? colors.success : assessment.verdict === 'problem' ? colors.error : assessment.verdict === 'not_ready' ? colors.warning : colors.textMuted;
  const next = assessment.missing[0];
  const check = next ? criteria.checks.find((item) => item.id === next.id) : null;
  const needsTemperature = Boolean(next && next.id === 'temperature') || Boolean(criteria.measured && assessment.missing.some((item) => item.id === 'temperature'));

  const record = () => {
    const value = Number(reading.replace(',', '.'));
    if (!Number.isFinite(value) || !reading.trim()) { setProblem('Type the number on the thermometer.'); return; }
    if (!unit) { setProblem('Choose Celsius or Fahrenheit.'); return; }
    const checked = checkReading(value, unit);
    if (!checked.ok) { setProblem(checked.error || 'That reading is not possible. Check the thermometer.'); return; }
    setProblem('');
    onTemperature(value, unit);
    setReading('');
  };

  const chip = (label: string, onPress: () => void, key: string, selected = false) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress}
      style={({ pressed }) => ({ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', borderWidth: 1, borderColor: selected ? colors.accentFill : colors.line, backgroundColor: selected ? colors.accentSoft : pressed ? colors.surfaceSoft : colors.surface })}>
      <Text style={{ color: selected ? colors.accent : colors.text, fontFamily: 'Figtree_600SemiBold', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );

  return (
    <View accessibilityLabel="Is this step ready?" style={{ gap: 10, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 15 }}>Is this step ready?</Text>
        <View style={{ paddingHorizontal: 10, minHeight: 28, borderRadius: 14, borderWidth: 1, borderColor: tone, justifyContent: 'center' }}>
          <Text accessibilityLiveRegion="polite" style={{ color: tone, fontFamily: 'Figtree_700Bold', fontSize: 13 }}>{assessment.label}</Text>
        </View>
      </View>
      {assessment.reasons.slice(0, 3).map((line) => <Text key={line} style={{ color: colors.text, lineHeight: 20, fontSize: 14 }}>{line}</Text>)}
      {assessment.verdict !== 'ready' && assessment.recovery?.[0] ? <Text style={{ color: colors.text, lineHeight: 20, fontSize: 14 }}>{assessment.recovery[0]}</Text> : null}
      {assessment.safetyNote ? <Text accessibilityRole="alert" style={{ color: colors.warning, lineHeight: 20, fontSize: 13, fontFamily: 'Figtree_600SemiBold' }}>{assessment.safetyNote}</Text> : null}
      {check ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', lineHeight: 20 }}>{check.question}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {check.options.map((option) => chip(option.label, () => onAnswer(check.id, option.id), `${check.id}:${option.id}`))}
          </View>
        </View>
      ) : null}
      {needsTemperature ? (
        <View style={{ gap: 8 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', lineHeight: 20 }}>Thermometer reading{criteria.measured?.location ? `, ${criteria.measured.location}` : ''}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <TextInput accessibilityLabel="Thermometer reading" keyboardType="decimal-pad" value={reading} onChangeText={(value) => setReading(value.replace(/[^0-9.,]/g, '').slice(0, 5))} placeholder="165" placeholderTextColor={colors.textMuted}
              style={{ width: 84, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.background, color: colors.text }} />
            {chip('°C', () => setUnit('C'), 'unit-c', unit === 'C')}
            {chip('°F', () => setUnit('F'), 'unit-f', unit === 'F')}
            {chip('Record', record, 'record')}
          </View>
          {problem ? <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: 13 }}>{problem}</Text> : null}
        </View>
      ) : null}
      <Text style={{ color: colors.textMuted, fontSize: 12, lineHeight: 17 }}>These are your own answers. Chef cannot see, taste or measure your food. A timer or a photo never makes a step ready on its own.</Text>
    </View>
  );
}
