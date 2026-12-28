import { useFocusEffect } from '@react-navigation/native';
import { useWindowDimensions } from '@/kit/appWindow';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { Icon, IconName } from '@/kit/Icon';
import { Rise, usePress } from '@/kit/Motion';
import { Sheet } from '@/kit/Sheet';
import { DishPhoto, GroupRow, MenuGroup, Status, useLoad } from '@/features/menu/ui';
import { recipes as catalogRecipes } from '../../../backend/data.js';
import { kitchen } from '@/lib/kitchen';
import { addDays, isoDay, mealOf, startOf, Week } from '@/lib/plan';
import { cardTime } from '@/lib/time';
import { cookHref, parseCookPlan, pendingPlanMeals } from '../../../shared/cook-flow';
import { useTheme } from '@/theme/ThemeProvider';

const mealName = (meal: string) => meal.replace(/^./, (value) => value.toUpperCase());

// Cook owns execution. Scheduling, shopping and preparing ahead stay in Plan.
// tools={false} shows only today's cooking; the screen hosting it places the cooking help itself.
export function CookingBoard({ tools = true, compactEmpty = false, hideEmpty = false, quiet = false }: { tools?: boolean; compactEmpty?: boolean; hideEmpty?: boolean; quiet?: boolean } = {}) {
  const router = useRouter();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ recipe?: string; planStart?: string; planDay?: string; planMeal?: string }>();
  const selection = parseCookPlan(params);
  const load = useCallback(async () => {
    const [session, stored, pantry] = await Promise.all([kitchen.cook(), kitchen.mealPlan(), kitchen.pantry()]);
    const week = (stored as Week) || {};
    return { session, week: { ...week, start: week.start || isoDay(startOf(week)) }, pantry };
  }, []);
  const { data, error, loading, reload } = useLoad(load);
  const visited = React.useRef(false);
  useFocusEffect(useCallback(() => { if (visited.current) reload(); else visited.current = true; }, [reload]));
  const [stopping, setStopping] = useState(false);
  const [stopError, setStopError] = useState('');
  const session = data?.session?.timersOnly ? null : data?.session;
  const requested = data && selection && selection.start === data.week.start ? data.week.days?.find((entry) => entry.id === params.recipe && entry.day === selection.day && mealOf(entry) === selection.meal && !(data.week.cooked || []).some((mark) => mark === `${entry.day}:${mealOf(entry)}` || (typeof mark === 'number' && mark === entry.day && mealOf(entry) === 'dinner'))) : null;
  const now = new Date();
  const today = data ? pendingPlanMeals(data.week, isoDay(now)) : [];
  const meals = (requested ? [requested] : today).filter((entry) => entry.id !== session?.recipeId).slice(0, 3);
  const [next, ...later] = session ? [null, ...meals] : meals;
  const allCooked = data && !today.length && pendingPlanMeals({ ...data.week, cooked: [] }, isoDay(now)).length > 0;
  const upcoming = data ? [1, 2, 3, 4, 5, 6].map((count) => ({ count, entry: pendingPlanMeals(data.week, isoDay(addDays(now, count)))[0] })).find((item) => item.entry) : undefined;
  const upcomingDay = upcoming ? (upcoming.count === 1 ? 'tomorrow' : addDays(now, upcoming.count).toLocaleDateString(undefined, { weekday: 'long' })) : '';

  const stopCooking = async () => {
    setStopError('');
    try {
      await kitchen.saveCook(null);
      setStopping(false);
      reload();
    } catch {
      setStopError("Couldn't stop this recipe. Please try again.");
    }
  };

  // The stop confirmation is shared by the quiet card and the full board.
  const stopSheet = <Sheet visible={stopping} onClose={() => setStopping(false)} title="Stop cooking?">
    <View style={{ gap: 12 }}>
      <Text style={[styles.sheetBody, { color: colors.textMuted }]}>This clears your place in {session?.title}. Your recipe and meal plan stay as they are.</Text>
      {stopError ? <Text style={[styles.sheetBody, { color: colors.error }]}>{stopError}</Text> : null}
      <Button label="Stop cooking" variant="destructive" onPress={stopCooking} />
      <Button label="Keep cooking" variant="secondary" onPress={() => setStopping(false)} />
    </View>
  </Sheet>;

  if (quiet) {
    if (data && session) {
      return <View style={{ gap: 6 }}>
        <QuietMeal colors={colors} eyebrow={`In progress · Step ${session.step + 1}`} title={session.title} action="Resume" name={`Resume ${session.title}`} onPress={() => router.push(cookHref(session.recipeId, session.plan, session.servings, session.revision))} />
        <Pressable accessibilityRole="button" accessibilityLabel={`Stop cooking ${session.title}`} onPress={() => setStopping(true)} style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}><Text style={[styles.quietLabel, { color: colors.textMuted }]}>Stop cooking</Text></Pressable>
        {stopSheet}
      </View>;
    }
    const planned = requested || today.find(entry => mealOf(entry) === 'dinner' && !entry.kind) || today[0] || null;
    if (data && planned) {
      return <QuietMeal colors={colors} eyebrow={requested ? `From your plan · ${mealName(mealOf(planned))}` : mealOf(planned) === 'dinner' ? 'Tonight’s plan' : `Today’s plan · ${mealName(mealOf(planned))}`} title={planned.title} detail={cardTime(planned)} action="Start" name={`Cook ${planned.title}`} onPress={() => router.push(cookHref(planned.id, { start: data.week.start, day: planned.day, meal: mealOf(planned) }, planned.cookFor))} />;
    }
    return null;
  }

  return (
    <View style={{ gap: 22 }}>
      {!data && loading ? <View style={[styles.hero, { minHeight: 188, backgroundColor: colors.skeleton }]} /> : null}
      <Status loading={false} error={!data && error ? "Couldn't load today's meals. You can still choose a recipe below." : ''} onRetry={reload}>
        {session ? <Rise><View style={[styles.hero, { backgroundColor: colors.goldSoft, borderColor: colors.line }]}>
          <Text style={[styles.eyebrow, { color: colors.warning }]}>In progress · Step {session.step + 1}</Text>
          <Text numberOfLines={3} style={[styles.heroTitle, { color: colors.text }]}>{session.title}</Text>
          <View style={styles.heroActions}>
            <HeroButton label="Continue" name={`Continue ${session.title}`} icon="play" onPress={() => router.push(cookHref(session.recipeId, session.plan, session.servings, session.revision))} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Stop cooking ${session.title}`} onPress={() => setStopping(true)} style={styles.heroQuiet}><Text style={[styles.quietLabel, { color: colors.textMuted }]}>Stop cooking</Text></Pressable>
          </View>
        </View></Rise> : next ? <Rise><PlanPlate entry={next} eyebrow={`${requested ? 'From your plan' : 'Up next'} · ${mealName(mealOf(next))}`} meta={cardTime(next)} onCook={() => router.push(cookHref(next.id, { start: data!.week.start, day: next.day, meal: mealOf(next) }, next.cookFor))} onRecipe={() => router.push(`/home/recipe/${next.id}`)} onOther={() => router.push('/explore?mode=all')} wide={width >= 720} /></Rise> : data && hideEmpty ? null : data && compactEmpty ? <Pressable accessibilityRole="button" accessibilityLabel={`${allCooked ? "Today's meals are done" : 'Nothing planned for today'}. Open your plan`} onPress={() => router.push('/home/meal-plan')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.surfaceSoft : colors.surface })}>
          <Icon name="cal" size={18} color={colors.accent} />
          <View style={{ flex: 1 }}><Text style={{ color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 15 }}>{allCooked ? "Today's meals are done" : 'Nothing planned for today'}</Text><Text style={{ color: colors.textMuted, fontFamily: 'Inter_400Regular', fontSize: 13, lineHeight: 18 }}>{upcoming ? `Next: ${upcoming.entry.title}, ${upcomingDay}` : allCooked ? 'Everything planned for today is cooked.' : 'Plan your week'}</Text></View>
          <Icon name="chev" size={18} color={colors.textMuted} />
        </Pressable> : data ? <Rise><View style={[styles.hero, { backgroundColor: colors.surface, borderColor: colors.surface }]}>
          <Text style={[styles.heroTitle, { color: colors.text }]}>{allCooked ? "Today's meals are done" : 'Nothing planned for today'}</Text>
          <Text style={[styles.heroBody, { color: colors.textMuted }]}>{upcoming ? `Next in your plan: ${upcoming.entry.title}, ${upcomingDay}.` : allCooked ? 'Everything planned for today is cooked.' : 'Plan your week and each meal will be waiting here on the day.'}</Text>
          <View style={styles.heroActions}><HeroButton label={upcoming || allCooked ? 'Open your plan' : 'Plan your week'} icon="cal" onPress={() => router.push('/home/meal-plan')} /></View>
        </View></Rise> : null}
        {later.length ? <View style={{ gap: 10 }}>
          <Text style={[styles.heading, { color: colors.text }]}>{session ? 'Also today' : 'Later today'}</Text>
          {later.map((entry) => entry && <View key={`${entry.day}:${mealOf(entry)}`} style={[styles.meal, { backgroundColor: colors.surface, borderColor: colors.surface }]}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={[styles.mealTag, { color: colors.textMuted }]}>{[mealName(mealOf(entry)), entry.experience, cardTime(entry)].filter(Boolean).join(' · ')}</Text>
              <Text style={[styles.mealTitle, { color: colors.text }]}>{entry.title}</Text>
              {entry.waitNote ? <Text style={[styles.mealNote, { color: colors.warning }]}>{entry.waitNote}</Text> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Cook ${entry.title}`} onPress={() => router.push(cookHref(entry.id, { start: data!.week.start, day: entry.day, meal: mealOf(entry) }))} style={({ pressed }) => [styles.mealCook, { backgroundColor: pressed ? colors.surfaceSoft : colors.accentSoft }]}><Text style={[styles.mealCookLabel, { color: colors.accent }]}>Cook</Text></Pressable>
          </View>)}
        </View> : null}
      </Status>
      {tools ? <CookingTools wide={width >= 720} /> : null}
      {stopSheet}
    </View>
  );
}


// Cooking help and ideas, shown under today's cooking.
export function CookingTools({ wide }: { wide: boolean }) {
  const router = useRouter();
  return (
  // One list in one style. Discover is a tab, so it is not repeated here.
  <View style={[styles.groups, wide ? styles.groupsWide : null]}>
      <View style={{ flex: 1 }}><MenuGroup title="More to try">
        <GroupRow icon="wheel" title="Surprise me" body="Spin for a random meal idea" onPress={() => router.push('/home/spin')} />
        <GroupRow icon="cup" title="Make a smoothie" body="Build a blend from what you have" onPress={() => router.push('/home/smoothie')} />
        <GroupRow icon="bulb" title="Cooking tips" body="Simple habits for better food" onPress={() => router.push('/home/tips')} />
        <GroupRow icon="camera" title="Cuisine Studio" body="Turn your cooking clips into a short recipe video" onPress={() => router.push('/studio/create')} />
      </MenuGroup></View>
    </View>
  );
}

function PlanPlate({ entry, eyebrow, meta, onCook, onRecipe, onOther, wide }: { entry: { id: string; title: string; waitNote?: string }; eyebrow: string; meta?: string; onCook: () => void; onRecipe: () => void; onOther: () => void; wide: boolean }) {
  const { colors } = useTheme();
  const plate = (catalogRecipes as { id: string }[]).find((recipe) => recipe.id === entry.id);
  return <View style={[styles.hero, styles.plate, wide ? styles.plateWide : null, { backgroundColor: colors.surface, borderColor: colors.surface }]}>
    {plate ? <DishPhoto recipe={plate as never} style={wide ? styles.platePhoto : styles.platePhotoStack} /> : null}
    <View style={{ flex: 1, gap: 8, justifyContent: 'center' }}>
      <Text style={[styles.eyebrow, { color: colors.text }]}>{eyebrow}</Text>
      <Text numberOfLines={2} style={[styles.heroTitle, { color: colors.text, fontSize: 24, lineHeight: 30 }]}>{entry.title}</Text>
      <Text style={[styles.heroBody, { color: colors.text }]}>{[meta, entry.waitNote || 'Planned for this meal. Open the recipe, start cooking, or choose another dish.'].filter(Boolean).join(' · ')}</Text>
      <View style={styles.heroActions}>
        <HeroButton label="Start cooking" name={`Cook ${entry.title}`} icon="play" onPress={onCook} />
        <Pressable accessibilityRole="button" accessibilityLabel={`View ${entry.title}`} onPress={onRecipe} style={styles.heroQuiet}><Text style={[styles.quietLabel, { color: colors.accent }]}>View recipe</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Find something else" onPress={onOther} style={styles.heroQuiet}><Text style={[styles.quietLabel, { color: colors.text }]}>Find something else</Text></Pressable>
      </View>
    </View>
  </View>;
}

function QuietMeal({ colors, eyebrow, title, detail, action, name, onPress }: { colors: { text: string; textMuted: string; surfaceSoft: string; accentSoft: string; accentFill: string; onAccent: string }; eyebrow: string; title: string; detail?: string; action: string; name?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name || `${eyebrow}. ${title}`} accessibilityHint={`${eyebrow}. ${title}`} onPress={onPress} style={({ pressed }) => [{ borderRadius: 18, backgroundColor: pressed ? colors.surfaceSoft : colors.accentSoft, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 13, letterSpacing: 0 }}>{eyebrow}</Text>
        <Text numberOfLines={1} style={{ color: colors.text, fontFamily: 'Inter_700Bold', fontSize: 17 }}>{title}</Text>
        {detail ? <Text style={{ color: colors.textMuted, fontFamily: 'Inter_400Regular', fontSize: 13 }}>{detail}</Text> : null}
      </View>
      <View style={{ minHeight: 40, borderRadius: 20, paddingHorizontal: 14, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: colors.onAccent, fontFamily: 'Inter_700Bold', fontSize: 14 }}>{action}</Text></View>
    </Pressable>
  );
}

function HeroButton({ label, name, icon, onPress }: { label: string; name?: string; icon: IconName; onPress: () => void }) {
  const { colors } = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name || label} onPress={(event) => press.onPress(event, onPress)} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[styles.heroButton, press.style, { backgroundColor: colors.accentFill }]}>
        <Icon name={icon} size={18} color={colors.onAccent} />
        <Text style={[styles.heroButtonLabel, { color: colors.onAccent }]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 24, borderWidth: 1, padding: 22, gap: 8 },
  plate: { gap: 16 },
  plateWide: { flexDirection: 'row', alignItems: 'center' },
  platePhoto: { width: 220, height: 150, borderRadius: 16 },
  platePhotoStack: { width: '100%', height: 160, borderRadius: 16 },
  eyebrow: { fontFamily: 'Inter_600SemiBold', fontSize: 13, letterSpacing: 0.2 },
  heroTitle: { fontFamily: 'Inter_700Bold', fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  heroBody: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 22 },
  heroMeta: { fontFamily: 'Inter_500Medium', fontSize: 14 },
  wait: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  waitNote: { flex: 1, fontFamily: 'Inter_500Medium', fontSize: 14, lineHeight: 20 },
  heroActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10 },
  heroButton: { minHeight: 48, borderRadius: 24, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  heroButtonLabel: { fontFamily: 'Inter_700Bold', fontSize: 15 },
  heroQuiet: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
  quietLabel: { fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  heading: { fontFamily: 'Inter_700Bold', fontSize: 21, lineHeight: 26, letterSpacing: -0.3 },
  meal: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20, borderWidth: 1 },
  mealTag: { fontFamily: 'Inter_500Medium', fontSize: 13 },
  mealTitle: { fontFamily: 'Inter_700Bold', fontSize: 16, lineHeight: 21 },
  mealNote: { fontFamily: 'Inter_500Medium', fontSize: 13, lineHeight: 18 },
  mealCook: { minHeight: 44, minWidth: 68, borderRadius: 22, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  mealCookLabel: { fontFamily: 'Inter_700Bold', fontSize: 14 },
  groups: { gap: 22 },
  groupsWide: { flexDirection: 'row', gap: 16 },
  sheetBody: { fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 22 },
});
