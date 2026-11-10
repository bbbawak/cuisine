import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { SegmentedControl } from '@/kit/Fields';
import { ensureSupabase } from '@/lib/supabase';
import { signOutStudio, studioYou } from '@/lib/studio';
import { ThemeChoice, useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { type } from '@/theme/typography';

export default function SettingsScreen() {
  const { colors, choice, setChoice } = useTheme();
  const router = useRouter();
  const [username, setUsername] = React.useState('');
  React.useEffect(() => {
    studioYou().then((you) => setUsername(you.username || '')).catch(() => undefined);
  }, []);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: space.screen, paddingTop: 64, gap: 16, paddingBottom: 120 }}>
      <Text style={[type.display, { color: colors.text, fontSize: 28 }]}>Settings</Text>
      <Text style={[type.meta, { color: colors.textMuted }]}>Theme</Text>
      <SegmentedControl<ThemeChoice>
        label="Theme"
        value={choice}
        onChange={setChoice}
        options={[
          { value: 'system', label: 'System' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
      />
      <Button label="Your food interests" variant="secondary" onPress={() => router.push('/profile/tastes')} />
      <Button label="Catalog coverage" variant="secondary" onPress={() => router.push('/admin/coverage')} />
      <View style={{ gap: 10 }}>
        <Text style={[type.meta, { color: colors.textMuted, lineHeight: 20 }]}>Saved recipes, the shopping list, cookbook folders, and chef notes stay on this device. Accounts and community records are saved by the API. Cross-device kitchen sync needs a configured hosted connection.</Text>
        {username ? (
          <Button
            label="Sign out"
            variant="destructive"
            onPress={async () => {
              await (await ensureSupabase())?.auth.signOut();
              await signOutStudio();
              setUsername('');
              router.replace('/sign-in');
            }}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}
