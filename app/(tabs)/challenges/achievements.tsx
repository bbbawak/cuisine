import { loadPublishedCatalog } from '@/lib/catalog';
import React from 'react';
import { Text, View } from 'react-native';
import { chefApi } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export function AchievementsBody() {
  const { colors } = useTheme();
  const load = React.useCallback(async () => {
    const [saved, memories, pantry, notes, catalog, local] = await Promise.all([
      kitchen.saved(),
      kitchen.memories(),
      kitchen.pantry(),
      kitchen.notes(),
      loadPublishedCatalog(),
      chefApi.localRecipes(),
    ]);
    const byId = new Map([...local, ...catalog.recipes].map((recipe) => [recipe.id, recipe]));
    const kept = saved.map((id) => byId.get(id)).filter((recipe): recipe is NonNullable<typeof recipe> => Boolean(recipe));
    const cuisines = new Set(kept.map((recipe) => recipe.cuisine).filter(Boolean));
    return [
      { id: 'saved', name: 'Recipes kept', description: 'Save recipes on this device.', progress: saved.length, target: 5 },
      { id: 'places', name: 'More than one kitchen', description: 'Save recipes from different cuisines.', progress: cuisines.size, target: 4 },
      { id: 'together', name: 'Cooked together', description: 'Finish a cook and save the recipe from the session.', progress: memories.length, target: 3 },
      { id: 'stocked', name: 'Kitchen stocked', description: 'Foods listed in My Kitchen.', progress: pantry.length, target: 8 },
      { id: 'notes', name: 'Chef remembers', description: 'Write a note the assistant can use.', progress: notes.trim() ? 1 : 0, target: 1 },
    ];
  }, []);
  const { data, error, loading, reload } = useLoad(load);
  const badges = data || [];
  return (
    <Status loading={loading} error={error ? "Couldn't load achievements." : ''} onRetry={reload}>
      <View style={{ gap: 10 }}>
        {badges.map((badge) => {
          const ratio = Math.min(1, badge.target ? badge.progress / badge.target : 0);
          return (
            <View key={badge.id} style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 8 }}>
              <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{badge.name}</Text>
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>{badge.description}</Text>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceSoft, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round(ratio * 100)}%`, height: 8, backgroundColor: colors.accentFill }} />
              </View>
              <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_600SemiBold', fontSize: 12 }}>{Math.min(badge.progress, badge.target)} / {badge.target}</Text>
            </View>
          );
        })}
      </View>
    </Status>
  );
}

export default function AchievementsScreen() {
  return (
    <Page title="Achievements">
      <AchievementsBody />
    </Page>
  );
}
