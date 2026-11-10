import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { saveStudioYou, studioApi, studioYou } from '@/lib/studio';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function MyChefProfile() {
  const { colors } = useTheme();
  const router = useRouter();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [isPrivate, setPrivate] = useState(false);
  const [phone, setPhone] = useState('');
  const [notifyLive, setNotify] = useState(true);
  const [message, setMessage] = useState('');
  const [counts, setCounts] = useState<{ followers: number; following: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = React.useCallback(async () => studioYou(), []);
  const { data, error, loading, reload } = useLoad(load);

  React.useEffect(() => {
    if (data?.name) setName(data.name);
    if (data?.username) setUsername(data.username);
    if (!data?.username) return;
    studioApi.profile(data.username, data).then((body) => {
      setBio(body.profile.bio || '');
      setPrivate(body.profile.isPrivate);
      setPhone(body.profile.phone || '');
      setNotify(body.profile.notifyLive !== false);
    }).catch(() => undefined);
  }, [data]);

  async function save() {
    if (!data) return;
    setBusy(true);
    setMessage('');
    try {
      const you = await saveStudioYou(name);
      const body = await studioApi.saveProfile({ personId: you.id, name: you.name, username: you.username || username, bio, isPrivate, notifyLive, phone });
      router.replace(`/studio/chef/${body.profile.username}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save the profile.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Your chef profile" subtitle="This name is public on this server. Your pantry, receipts, and shopping list stay on this device.">
      <Status loading={loading} error={error ? "Couldn't load your profile." : ''} onRetry={reload}>
        <Field label="Display name" value={name} onChange={setName} placeholder="Not your legal name" />
        <Field label="Username" value={username} onChange={setUsername} placeholder="letters and numbers" />
        <Field label="Bio" value={bio} onChange={setBio} placeholder="What you like to cook" />
        <Field label="Phone, optional" value={phone} onChange={setPhone} placeholder="So friends can find you" />
        <Text style={{ color: colors.textMuted, lineHeight: 20 }}>The phone number is hidden. Friends who allow contacts can match it. It is not shown on your profile.</Text>
        <Choice on={isPrivate} label="Private account. New follows wait for your approval." onPress={() => setPrivate((value) => !value)} />
        <Choice on={notifyLive} label="In-app note when someone you follow goes live" onPress={() => setNotify((value) => !value)} />
        <Text style={{ color: colors.textMuted, lineHeight: 20 }}>An account stays up while this server is running. Push alerts are not available yet. Apple and Google sign-in are not available yet.</Text>
        <Button label="Save profile" loading={busy} onPress={save} />
        {message ? <Text style={{ color: colors.error }}>{message}</Text> : null}
      </Status>
    </Page>
  );
}

function Field({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium' }}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.textMuted} style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, fontSize: 17, paddingVertical: 8 }} />
    </View>
  );
}

function Choice({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Text accessibilityRole="button" onPress={onPress} style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{on ? '✓ ' : ''}{label}</Text>
  );
}
