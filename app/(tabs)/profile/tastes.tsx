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
  const [note, setNote] = useState('');
  const load = useCallback(async () => { const tastes = await kitchen.tastes(); setPicked(tastes.cuisines || []); return tastes; }, []);
  const { data, loading, error, reload } = useLoad(load);
  return <Page title="Your food interests" subtitle="You choose what's familiar and what to explore.">
    <Status loading={loading} error={error ? 'Could not load your preferences.' : ''} onRetry={reload}>
      <TastePicker value={picked} onChange={setPicked} />
      <Button label="Save interests" onPress={async () => { try { await kitchen.saveTastes({ ...data!, cuisines: picked }); setNote('Saved. Your dietary restrictions and allergies are unchanged.'); } catch { setNote('Could not save. Please try again.'); } }} />
      {note ? <Text style={{ color: colors.textMuted }}>{note}</Text> : null}
    </Status>
  </Page>;
}
