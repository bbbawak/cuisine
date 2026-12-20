import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { kitchen } from '@/lib/kitchen';
import { ALLERGENS, DIETS, emptyLife, GOAL_GROUPS, goalLabel, Life, MEDICAL, MODES, Person, proteinAdvice, RuleKind, TIMES } from '@/lib/safety';
import { Choice, Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

const KINDS: { id: RuleKind; label: string }[] = [
  { id: 'allergy', label: 'Allergy' },
  { id: 'intolerance', label: 'Intolerance' },
  { id: 'dislike', label: 'Dislike' },
];

export default function LifeScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [life, setLife] = useState<Life>(emptyLife());
  const [personId, setPersonId] = useState('you');
  const [custom, setCustom] = useState('');
  const [newName, setNewName] = useState('');

  useEffect(() => {
    kitchen.life().then((stored) => {
      const next = { ...emptyLife(), ...stored, people: stored.people?.length ? stored.people : emptyLife().people };
      setLife(next);
      setPersonId(next.people[0]?.id || 'you');
    }).catch(() => undefined);
  }, []);

  function commit(next: Life) {
    setLife(next);
    kitchen.saveLife(next).catch(() => undefined);
  }

  const person = life.people.find((item) => item.id === personId) || life.people[0];
  const advice = proteinAdvice(life);
  const selected = life.goals.length;

  function updatePerson(patch: Partial<Person>) {
    commit({ ...life, people: life.people.map((item) => (item.id === person.id ? { ...item, ...patch } : item)) });
  }

  function toggleGoal(id: string) {
    const on = life.goals.includes(id);
    if (on && life.primary === id) {
      const goals = life.goals.filter((goal) => goal !== id);
      commit({ ...life, goals, primary: goals[0] || '' });
      return;
    }
    if (on) {
      commit({ ...life, primary: id });
      return;
    }
    commit({ ...life, goals: [...life.goals, id], primary: life.primary || id });
  }

  function toggleRule(id: string) {
    const rules = person.rules.some((rule) => rule.id === id)
      ? person.rules.filter((rule) => rule.id !== id)
      : [...person.rules, { id, kind: 'allergy' as RuleKind, severity: 'unknown' as const }];
    updatePerson({ rules });
  }

  function setKind(id: string, kind: RuleKind) {
    updatePerson({ rules: person.rules.map((rule) => (rule.id === id ? { ...rule, kind } : rule)) });
  }

  function addPerson(child: boolean) {
    const name = newName.trim();
    if (!name) return;
    const id = `p-${Date.now()}`;
    commit({ ...life, people: [...life.people, { id, name, child, age: '', rules: [] }] });
    setPersonId(id);
    setNewName('');
  }

  return (
    <Page title="Food and lifestyle" subtitle="Saved on this device. Allergies are checked against written ingredient names. A meal is never marked allergy-safe.">
      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Modes</Text>
      <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Turn on more than one. They use this same profile.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {MODES.map(([id, label]) => (
          <Choice key={id} label={label} selected={life.modes.includes(id)} onPress={() => commit({ ...life, modes: life.modes.includes(id) ? life.modes.filter((mode) => mode !== id) : [...life.modes, id] })} />
        ))}
      </View>

      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{selected ? `${selected} goals` : 'Goals'}</Text>
      <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{life.primary ? `Primary: ${goalLabel(life.primary)}. Tap a selected goal to make it primary. Tap the primary goal to remove it.` : 'Choose any goals. The first one starts as primary.'}</Text>
      {GOAL_GROUPS.map((group) => (
        <View key={group.title} style={{ gap: 8 }}>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold' }}>{group.title}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {group.items.map(([id, label]) => (
              <Choice key={id} label={life.primary === id ? `${label} · Primary` : label} selected={life.goals.includes(id)} onPress={() => toggleGoal(id)} />
            ))}
          </View>
        </View>
      ))}

      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Total time</Text>
      <Text style={{ color: colors.textMuted, lineHeight: 20 }}>This is the total time written on the recipe. Hands-on time is not stored.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TIMES.map((minutes) => (
          <Choice key={minutes} label={minutes ? `${minutes} min or less` : 'Any time'} selected={life.maxMinutes === minutes} onPress={() => commit({ ...life, maxMinutes: minutes })} />
        ))}
      </View>

      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Household</Text>
      <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Each person keeps their own allergies. One meal plan has to fit all of them.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {life.people.map((item) => (
          <Choice key={item.id} label={item.child ? `${item.name} · Child` : item.name} selected={item.id === person?.id} onPress={() => setPersonId(item.id)} />
        ))}
      </View>
      {person ? (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Choice label="Adult" selected={!person.child} onPress={() => updatePerson({ child: false })} />
            <Choice label="Child" selected={person.child} onPress={() => updatePerson({ child: true })} />
          </View>
          <Field label="Age, optional" value={person.age} onChangeText={(age) => updatePerson({ age })} placeholder="Years, or months for a baby (e.g. 9 months)" />
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Allergies, intolerances, and dislikes</Text>
          <Text style={{ color: colors.textMuted, lineHeight: 20 }}>An allergy excludes a matching ingredient name. A dislike only hides a recipe. They are not the same check.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {ALLERGENS.map((item) => (
              <Choice key={item.id} label={item.label} selected={person.rules.some((rule) => rule.id === item.id)} onPress={() => toggleRule(item.id)} />
            ))}
          </View>
          {person.rules.map((rule) => (
            <View key={rule.id} style={{ gap: 8 }}>
              <Text style={{ color: colors.text }}>{rule.custom || ALLERGENS.find((item) => item.id === rule.id)?.label || rule.id}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {KINDS.map((kind) => (
                  <Choice key={kind.id} label={kind.label} selected={rule.kind === kind.id} onPress={() => setKind(rule.id, kind.id)} />
                ))}
              </View>
            </View>
          ))}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(['unknown', 'mild', 'severe'] as const).map((severity) => (
              <Choice key={severity} label={severity === 'severe' ? 'Severe reaction' : severity === 'mild' ? 'Mild reaction' : 'Severity unknown'} selected={person.rules[0]?.severity === severity || (!person.rules.length && severity === 'unknown')} onPress={() => updatePerson({ rules: person.rules.map((rule) => ({ ...rule, severity })) })} />
            ))}
          </View>
          <Field label="Other ingredient" value={custom} onChangeText={setCustom} placeholder="An ingredient name" suggest="ingredient" />
          <Button label="Add that ingredient as an allergy" variant="secondary" onPress={() => {
            const word = custom.trim();
            if (word.length < 3) return;
            updatePerson({ rules: [...person.rules, { id: `custom:${word.toLowerCase()}`, kind: 'allergy', severity: 'unknown', custom: word }] });
            setCustom('');
          }} />
          {person.id !== 'you' ? <Button label={`Remove ${person.name}`} variant="secondary" onPress={() => {
            const people = life.people.filter((item) => item.id !== person.id);
            commit({ ...life, people });
            setPersonId(people[0]?.id || 'you');
          }} /> : null}
        </View>
      ) : null}
      <Field label="Another person" value={newName} onChangeText={setNewName} placeholder="Name" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Button label="Add an adult" variant="secondary" onPress={() => addPerson(false)} />
        <Button label="Add a child" variant="secondary" onPress={() => addPerson(true)} />
      </View>

      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Diet choices</Text>
      <Text style={{ color: colors.textMuted, lineHeight: 20 }}>These follow ingredient names. Halal, kosher, and gluten-free are not certifications.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {DIETS.map(([id, label]) => (
          <Choice key={id} label={label} selected={life.diets.includes(id)} onPress={() => commit({ ...life, diets: life.diets.includes(id) ? life.diets.filter((diet) => diet !== id) : [...life.diets, id] })} />
        ))}
      </View>

      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Health notes</Text>
      <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Cuisine does not invent carbohydrate, sodium, or calorie targets. Use a clinician's numbers.</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {MEDICAL.map(([id, label]) => (
          <Choice key={id} label={label} selected={life.medical.includes(id)} onPress={() => commit({ ...life, medical: life.medical.includes(id) ? life.medical.filter((item) => item !== id) : [...life.medical, id] })} />
        ))}
      </View>

      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Illustrative protein</Text>
      <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Optional, for a healthy adult. This is not a prescription. The range used here is 1.4 to 2.0 g per kg.</Text>
      <Field label="Body weight, kg" value={life.weightKg} onChangeText={(weightKg) => commit({ ...life, weightKg })} placeholder="80" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {[1.4, 1.6, 1.8, 2].map((factor) => (
          <Choice key={factor} label={`${factor} g/kg`} selected={life.proteinFactor === factor} onPress={() => commit({ ...life, proteinFactor: factor })} />
        ))}
      </View>
      {advice.note ? <Text style={{ color: colors.text, lineHeight: 20 }}>{advice.note}</Text> : null}
      {/* The household diet becomes the planner's diet, so both pages say the same thing. */}
      <Button label="Use this in the meal plan" onPress={async () => { const prefs = await kitchen.planPrefs(); await kitchen.savePlanPrefs({ ...prefs, diets: [...life.diets] }); router.push('/home/meal-plan'); }} />
    </Page>
  );
}
