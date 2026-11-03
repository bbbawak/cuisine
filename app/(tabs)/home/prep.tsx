import { useRouter } from 'expo-router';
import { Button } from '@/kit/Button';
import React, { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { PlanDay } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

type Task = { id: string; label: string; done: boolean };

function tasksFrom(days: PlanDay[]) {
  const seen = new Map<string, string[]>();
  days.forEach((day) => {
    (day.ingredients || []).forEach((item) => {
      const name = item.name.trim();
      if (!name || ['salt', 'water', 'oil', 'vegetable oil', 'olive oil', 'cooking oil', 'black pepper'].includes(name.toLowerCase())) return;
      const titles = seen.get(name.toLowerCase()) || [];
      if (!titles.includes(day.title)) titles.push(day.title);
      seen.set(name.toLowerCase(), titles);
    });
  });
  return [...seen.entries()]
    .filter(([, titles]) => titles.length > 1)
    .map(([name, titles]) => ({
      id: name,
      label: `Prepare ${name} once. It is used in ${titles.join(' and ')}.`,
      done: false,
    }));
}

export default function PrepScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [tasks, setTasks] = useState<Task[]>([]);
  const load = useCallback(async () => {
    const stored = await kitchen.mealPlan() as { days?: PlanDay[] } | null;
    const days = stored?.days || [];
    const saved = await kitchen.prep();
    const next = tasksFrom(days).map((task) => ({ ...task, done: saved.find((item) => item.id === task.id)?.done || false }));
    setTasks(next);
    return { days: days.length, shared: next.length };
  }, []);
  const { data, loading } = useLoad(load);
  const done = tasks.filter((task) => task.done).length;

  async function toggle(id: string) {
    const next = tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task));
    setTasks(next);
    await kitchen.savePrep(next.map((task) => ({ id: task.id, done: task.done })));
  }

  return (
    <Page title="Meal prep" subtitle="Get shared ingredients ready before you start cooking. Check each recipe before preparing ingredients together.">
      <Status loading={loading} empty={!loading && !data?.days ? 'Plan a week first. Prep tasks follow that plan.' : !loading && data?.days && !tasks.length ? 'No ingredient is shared by two dinners in this plan.' : ''}>
        <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{done} of {tasks.length} checked. Cooked food is not scheduled across a week of the fridge.</Text>
        <View style={{ gap: 10 }}>
          {tasks.map((task) => (
            <Pressable key={task.id} accessibilityRole="button" onPress={() => toggle(task.id)} style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 14 }}>
              <Text style={{ color: task.done ? colors.textMuted : colors.text, lineHeight: 22, textDecorationLine: task.done ? 'line-through' : 'none' }}>{task.done ? 'Done' : 'To do'} · {task.label}</Text>
            </Pressable>
          ))}
        </View>
      </Status>
      {!loading && !data?.days ? <Button label="Open Plan" onPress={() => router.push('/home/meal-plan')} /> : null}
    </Page>
  );
}
