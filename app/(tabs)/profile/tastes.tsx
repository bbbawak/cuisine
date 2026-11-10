import React, { useCallback, useState } from 'react';
import { Text } from 'react-native';
import { TastePicker } from '@/features/discovery/TastePicker';
import { Button } from '@/kit/Button';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { kitchen } from '@/lib/kitchen';
import { useTheme } from '@/theme/ThemeProvider';
export default function TasteSettings() {
  const { colors } = useTheme();
  const [picked, setPicked] = useState<string[]>([]);
  const [explore, setExplore] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const load = useCallback(async () => { const tastes = await kitchen.tastes(); setPicked(tastes.cuisines || []); setExplore(tastes.explore || []); return tastes; }, []);
  const { data, loading, error, reload } = useLoad(load);
  return <Page title="Your food interests" subtitle="You choose what's familiar and what to explore. These rank suggestions and do not hide other cuisines.">
    <Status loading={loading} error={error ? 'Could not load your preferences.' : ''} onRetry={reload}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Cuisines you enjoy</Text>
      <TastePicker value={picked} onChange={setPicked} />
      <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Cuisines to explore</Text>
      <TastePicker value={explore} onChange={setExplore} />
      <Button label="Save interests" onPress={async () => { try { await kitchen.saveTastes({ ...data!, cuisines: picked, explore }); setNote('Saved. Your dietary restrictions and allergies are unchanged.'); } catch { setNote('Could not save. Please try again.'); } }} />
      {note ? <Text style={{ color: colors.textMuted }}>{note}</Text> : null}
    </Status>
  </Page>;
}
