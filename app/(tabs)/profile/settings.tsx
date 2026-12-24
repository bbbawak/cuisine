import { DestinationHeading } from '@/kit/DestinationHeading';
import { useRouter } from 'expo-router';
import React from 'react';
import { Platform, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { SegmentedControl } from '@/kit/Fields';
import { ensureSupabase } from '@/lib/supabase';
import { signOutStudio, studioYou } from '@/lib/studio';
import { ThemeChoice, useTheme } from '@/theme/ThemeProvider';
import { GroupRow, MenuGroup, Page } from '@/features/menu/ui';
import { type } from '@/theme/typography';

export default function SettingsScreen() {
  const { colors, choice, setChoice } = useTheme();
  const router = useRouter();
  const [showInstall, setShowInstall] = React.useState(false);
  const [username, setUsername] = React.useState('');
  const [updateNote, setUpdateNote] = React.useState('');
  const [updateBusy, setUpdateBusy] = React.useState(false);
  const [waitingWorker, setWaitingWorker] = React.useState<ServiceWorker | null>(null);
  const worker = Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
  const reloadOnUpdate = React.useRef(false);
  React.useEffect(() => {
    if (!worker) return;
    const onControllerChange = () => {
      if (reloadOnUpdate.current) window.location.reload();
    };
    worker.addEventListener('controllerchange', onControllerChange);
    return () => worker.removeEventListener('controllerchange', onControllerChange);
  }, [worker]);

  const checkUpdate = async () => {
    if (!worker || updateBusy) return;
    setUpdateBusy(true);
    setUpdateNote('');
    try {
      const registration = await worker.getRegistration();
      if (!registration) {
        setUpdateNote('Open Cuisine online to set up app updates.');
        return;
      }
      await registration.update();
      setWaitingWorker(registration.waiting);
      setUpdateNote(registration.waiting ? 'An update is ready. Apply it when you’re ready to reload.'
        : registration.installing ? 'An update is downloading. Check again in a moment.'
        : 'Cuisine is up to date.');
    } catch {
      setUpdateNote('Couldn’t check for updates. Try again when you’re online.');
    } finally {
      setUpdateBusy(false);
    }
  };

  const applyUpdate = () => {
    if (!waitingWorker) return;
    reloadOnUpdate.current = true;
    waitingWorker.postMessage({ type: 'CUISINE_ACTIVATE_UPDATE' });
  };

  React.useEffect(() => {
    studioYou().then((you) => setUsername(you.username || '')).catch(() => undefined);
  }, []);
  return (
    <Page title="Settings" bare>
      <DestinationHeading icon="gear" title="Settings" />
      <MenuGroup title="Appearance">
        <View style={{ padding: 14, gap: 10 }}>
          <Text style={{color:colors.textMuted,lineHeight:20}}>Dark uses charcoal and glass. Light uses neutral porcelain. System follows your device. Your selection is saved here.</Text>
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
        </View>
      </MenuGroup>
      <MenuGroup title="Preferences">
        <GroupRow icon="heart" title="Food interests" onPress={() => router.push('/profile/tastes')} />
        <GroupRow icon="bell" title="Notifications" onPress={() => router.push('/home/notifications')} />
        <GroupRow icon="sparkle" title="Chloe memory" onPress={() => router.push('/profile/chef-memory')} />
        <GroupRow icon="user" title="Household and diet" onPress={() => router.push('/profile/life')} />
      </MenuGroup>
      {Platform.OS === 'web' ? <>
        <Button label={showInstall ? 'Hide installation steps' : 'Install Cuisine'} variant="secondary" onPress={() => setShowInstall(value => !value)} />
        {showInstall ? <View style={{ borderRadius: 16, padding: 14, gap: 6, backgroundColor: colors.surfaceSoft }}>
          <Text style={[type.meta, { color: colors.text }]}>iPhone or iPad</Text>
          <Text style={[type.meta, { color: colors.textMuted }]}>In Safari, open Share, choose Add to Home Screen, then enable Open as Web App if offered.</Text>
          <Text style={[type.meta, { color: colors.text }]}>Android or desktop</Text>
          <Text style={[type.meta, { color: colors.textMuted }]}>Open your browser’s menu and choose Install Cuisine or Add to Home Screen.</Text>
        </View> : null}
        {worker ? <>
          <Button label="Check for app update" variant="secondary" loading={updateBusy} onPress={checkUpdate} />
          {updateNote ? <Text accessibilityLiveRegion="polite" style={[type.meta, { color: colors.textMuted }]}>{updateNote}</Text> : null}
          {waitingWorker ? <Button label="Apply update and reload" onPress={applyUpdate} /> : null}
        </> : null}
      </> : null}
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
              router.replace('/home');
            }}
          />
        ) : null}
      </View>
    </Page>
  );
}
