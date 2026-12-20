import { TastePicker } from '@/features/discovery/TastePicker';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { Icon, IconName } from '@/kit/Icon';
import { Rise } from '@/kit/Motion';
import { kitchen } from '@/lib/kitchen';
import { markOnboarded } from '@/lib/onboarding';
import { ALLERGENS, DIETS } from '@/lib/safety';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Choice } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const PROMISES: { icon: IconName; title: string; body: string }[] = [
  { icon: 'search', title: 'Recipes from everywhere', body: 'Find food that fits your tastes, time, and ingredients.' },
  { icon: 'cal', title: 'A week planned in minutes', body: 'Breakfast, lunch, and dinner around your time and allergies.' },
  { icon: 'cart', title: 'Groceries that keep up', body: 'Your list updates whenever the plan changes.' },
];

export default function Onboarding() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const [explore, setExplore] = useState<string[]>([]);
  const [diets, setDiets] = useState<string[]>([]);
  const [allergies, setAllergies] = useState<string[]>([]);
  const [servings, setServings] = useState(2);


  const toggle = (list: string[], set: (next: string[]) => void, id: string) => set(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);

  async function finish() {
    const [tastes, prefs, life] = await Promise.all([kitchen.tastes(), kitchen.planPrefs(), kitchen.life()]);
    const people = life.people.length ? life.people : [{ id: 'you', name: 'You', child: false, age: '', rules: [] }];
    const [first, ...rest] = people;
    const kept = first.rules.filter((rule) => rule.kind !== 'allergy' || !ALLERGENS.some((item) => item.id === rule.id));
    await Promise.all([
      kitchen.saveTastes({ ...tastes, cuisines: picked }),
      kitchen.savePlanPrefs({ ...prefs, servings, diets, allergies }),
      kitchen.saveLife({ ...life, diets, people: [{ ...first, rules: [...kept, ...allergies.map((id) => ({ id, kind: 'allergy' as const, severity: 'unknown' as const }))] }, ...rest] }),
      markOnboarded(),
    ]);
    router.replace('/home');
  }

  async function skip() {
    await markOnboarded();
    router.replace('/home');
  }

  const last = step === 3;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[styles.top, { paddingTop: Math.max(16, insets.top) }]}>
        <View accessibilityRole="progressbar" accessibilityLabel="Setup progress" accessibilityValue={{ min: 0, max: 4, now: step + 1 }} style={styles.progress}>
          {[0, 1, 2, 3].map((index) => <View key={index} style={[styles.bar, { backgroundColor: index <= step ? colors.accentFill : colors.surfaceSoft }]} />)}
        </View>
        <Pressable accessibilityRole="button" onPress={skip} hitSlop={10} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}><Text style={{ color: colors.textMuted, fontFamily: 'Figtree_700Bold' }}>Skip</Text></Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.column}>
          {step === 0 ? (
            <Rise>
              <View style={[styles.welcome, { backgroundColor: colors.surface, borderColor: colors.line }]}>
                <View style={[styles.mark, { backgroundColor: colors.accentFill }]}><Icon name="hat" size={34} color={colors.onAccent} /></View>
                <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Cook the world, one week at a time.</Text>
                <View style={{ gap: 16 }}>
                  {PROMISES.map((item) => (
                    <View key={item.title} style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
                      <View style={[styles.promise, { backgroundColor: colors.accentSoft }]}><Icon name={item.icon} size={20} color={colors.accent} /></View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{item.title}</Text>
                        <Text style={[styles.sub, { color: colors.textMuted }]}>{item.body}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            </Rise>
          ) : null}
          {step === 1 ? (
            <>
              <Text style={[styles.title, { color: colors.text }]}>What do you love to eat?</Text>
              <TastePicker value={picked} onChange={setPicked} />
            </>
          ) : null}
          {step === 2 ? (
            <>
              <Text style={[styles.title, { color: colors.text }]}>Anything to avoid?</Text>
              <Text style={[styles.label, { color: colors.textMuted }]}>Diet</Text>
              <View style={styles.wrap}>{DIETS.map(([id, text]) => <Choice key={id} label={text} selected={diets.includes(id)} onPress={() => toggle(diets, setDiets, id)} />)}</View>
              <Text style={[styles.label, { color: colors.textMuted }]}>Allergies to avoid</Text>
              <View style={styles.wrap}>{ALLERGENS.map((item) => <Choice key={item.id} label={item.label} selected={allergies.includes(item.id)} onPress={() => toggle(allergies, setAllergies, item.id)} />)}</View>
              <Text style={[styles.sub, { color: colors.textMuted, fontSize: 13 }]}>Recipes are checked by their ingredient names. Packaged foods and shared equipment can still carry traces, so check labels too. You can change this any time in Profile.</Text>
            </>
          ) : null}
          {step === 3 ? (
            <>
              <Text style={[styles.title, { color: colors.text }]}>How many do you usually cook for?</Text>
              <Text style={[styles.sub, { color: colors.textMuted }]}>Shopping lists are scaled to this.</Text>
              <View style={styles.stepper}>
                <Pressable accessibilityRole="button" accessibilityLabel="Fewer people" onPress={() => setServings(Math.max(1, servings - 1))} style={[styles.stepBtn, { borderColor: colors.line, backgroundColor: colors.surface }]}><Text style={[styles.sign, { color: colors.text }]}>−</Text></Pressable>
                <View style={{ alignItems: 'center', minWidth: 90 }}>
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 52 }}>{servings}</Text>
                  <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>{servings === 1 ? 'person' : 'people'}</Text>
                </View>
                <Pressable accessibilityRole="button" accessibilityLabel="More people" onPress={() => setServings(Math.min(12, servings + 1))} style={[styles.stepBtn, { borderColor: colors.line, backgroundColor: colors.surface }]}><Text style={[styles.sign, { color: colors.text }]}>+</Text></Pressable>
              </View>
            </>
          ) : null}
        </View>
      </ScrollView>
      <View style={[styles.foot, { borderTopColor: colors.line, backgroundColor: colors.surface, paddingBottom: Math.max(20, insets.bottom) }]}>
        <View style={[styles.column, { flexDirection: 'row', gap: 10 }]}>
          {step ? <View style={{ flex: 1 }}><Button label="Back" variant="secondary" onPress={() => setStep(step - 1)} /></View> : null}
          <View style={{ flex: 2 }}><Button label={step === 0 ? 'Get started' : last ? 'Start cooking' : 'Continue'} onPress={() => (last ? finish() : setStep(step + 1))} /></View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 8 },
  progress: { flexDirection: 'row', gap: 6, flex: 1 },
  welcome: { gap: 24, padding: 22, borderRadius: 24, borderWidth: 1 },
  bar: { flex: 1, height: 4, borderRadius: 2 },
  body: { padding: 20, paddingTop: 36, alignItems: 'center' },
  column: { width: '100%', maxWidth: 560, gap: 18 },
  mark: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: 'Fraunces_600SemiBold', fontSize: 34, lineHeight: 40, letterSpacing: -0.6 },
  sub: { fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 },
  label: { fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 0, textTransform: 'none' },
  promise: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24, marginTop: 24 },
  stepBtn: { width: 56, height: 56, borderRadius: 28, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sign: { fontSize: 28, fontFamily: 'Figtree_500Medium', lineHeight: 30 },
  foot: { borderTopWidth: 1, padding: 16, paddingBottom: 24, alignItems: 'center' },
});
