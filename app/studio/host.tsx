import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi, Recipe } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { saveStudioYou, studioApi, studioYou } from '@/lib/studio';
import { DeviceCheck } from '@/features/studio/DeviceCheck';
import { Suggestions } from '@/features/menu/complete';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function HostStudioScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ recipe?: string; cohost?: string }>();
  const presetApplied = React.useRef(false);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [language, setLanguage] = useState('English');
  const [when, setWhen] = useState('');
  const [duration, setDuration] = useState('60');
  const [cohosts, setCohosts] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'followers' | 'invite'>('invite');
  const [stageCap, setStageCap] = useState<2 | 4>(4);
  const [guestsCanInvite, setGuestsCanInvite] = useState(false);
  const [recipeId, setRecipeId] = useState('');
  const [query, setQuery] = useState('');
  const [adult, setAdult] = useState(false);
  const [conduct, setConduct] = useState(false);
  const [chat, setChat] = useState(true);
  const [stageOpen, setStageOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = React.useCallback(async () => {
    const [you, recipes, trust] = await Promise.all([studioYou(), chefApi.recipes(), kitchen.trust()]);
    return { you, recipes: recipes.recipes, trust };
  }, []);
  const { data, error, loading, reload } = useLoad(load);

  React.useEffect(() => {
    if (!data) return;
    setName(data.you.name);
    setAdult(data.trust.adult);
    setConduct(data.trust.conduct);
    const guest = String(params.cohost || '').trim();
    if (guest) setCohosts((current) => current || guest);
    if (presetApplied.current) return;
    const match = data.recipes.find((item) => item.id === String(params.recipe || ''));
    if (!match) return;
    presetApplied.current = true;
    setRecipeId(match.id);
    setTitle((current) => current || `Cook ${match.title} together`);
  }, [data, params.recipe, params.cohost]);

  const recipes = (data?.recipes || []).filter((item) => {
    const q = query.trim().toLowerCase();
    return !q || `${item.title} ${item.cuisine}`.toLowerCase().includes(q);
  }).slice(0, 8);
  const picked = (data?.recipes || []).find((item) => item.id === recipeId);

  async function publish(goLive: boolean, draft = false) {
    if (!data) return;
    const display = name.trim();
    if (!display) {
      setMessage('Add a display name. Not your legal name.');
      return;
    }
    if (!title.trim() || !picked) {
      setMessage('Add a title and choose a recipe.');
      return;
    }
    if (!adult || !conduct) {
      setMessage('Confirm both lines before hosting.');
      return;
    }
    let startsAt = '';
    if (!goLive && !draft) {
      const match = when.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/);
      if (!match) {
        setMessage('Use a local time like 2026-10-30 18:00, or go live now.');
        return;
      }
      startsAt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5])).toISOString();
    }
    setBusy(true);
    setMessage('');
    try {
      const you = await saveStudioYou(display);
      await kitchen.saveTrust({ adult: true, conduct: true });
      const body = await studioApi.create({
        title: title.trim(),
        description: details.trim(),
        recipeId: picked.id,
        cuisine: picked.cuisine,
        language: language.trim() || 'English',
        hostName: you.name,
        hostId: you.id,
        visibility,
        stageCap,
        guestsCanInvite,
        chat,
        stageOpen,
        goLive: draft ? false : goLive,
        draft,
        startsAt,
        duration: Number(duration) || 60,
        adult: true,
        conduct: true,
        recording: false,
      });
      for (const person of cohosts.split(',').map((item) => item.trim()).filter(Boolean)) {
        await studioApi.invite(body.session.code, you, person, 'cohost');
      }
      router.replace(`/studio/${body.session.code}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not create the session.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Create a cooking room" subtitle="A simple setup. The recipe guides the room, and the camera stays off until you turn it on.">
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} onRetry={reload}>
        <Field label="Display name" value={name} onChange={setName} placeholder="Not your legal name" />
        <Field label="Title" value={title} onChange={setTitle} placeholder="Cook Jollof Rice together" suggest="food" />
        <Field label="Description" value={details} onChange={setDetails} placeholder="What you will cook and who it is for" />
        <Field label="Language" value={language} onChange={setLanguage} placeholder="English" suggest="any" options={['Arabic', 'Chinese', 'English', 'French', 'Hindi', 'Pidgin', 'Portuguese', 'Spanish', 'Swahili']} />
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium' }}>Who can join?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([['invite', 'Private'], ['followers', 'Followers'], ['public', 'Public']] as const).map(([key, label]) => (
            <Chip key={key} label={label} on={visibility === key} onPress={() => setVisibility(key)} />
          ))}
        </View>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>
          Private is invited people only. Followers can find it after they follow you. Public is listed for anyone to watch.
        </Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium' }}>On camera</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip label="2" on={stageCap === 2} onPress={() => setStageCap(2)} />
          <Chip label="4" on={stageCap === 4} onPress={() => setStageCap(4)} />
          <Chip label="6 · Not available yet" on={false} disabled onPress={() => undefined} />
        </View>
        <Check on={guestsCanInvite} label="Allow invited guests to invite others" onPress={() => setGuestsCanInvite((value) => !value)} />
        <Check on={chat} label="Allow live comments" onPress={() => setChat((value) => !value)} />
        <Check on={stageOpen} label="Allow requests to join on camera" onPress={() => setStageOpen((value) => !value)} />
        <View style={{ gap: 4 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Recording</Text>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular' }}>Not available yet. Recording stays off.</Text>
        </View>
        <Field label="Recipe" value={query} onChange={setQuery} placeholder="Search recipes" suggest="food" />
        {picked ? <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Selected: {picked.title}</Text> : null}
        <View style={{ gap: 8 }}>
          {recipes.map((item: Recipe) => (
            <Pressable key={item.id} accessibilityRole="button" onPress={() => setRecipeId(item.id)} style={{ paddingVertical: 6 }}>
              <Text style={{ color: recipeId === item.id ? colors.accent : colors.text, fontFamily: 'Figtree_600SemiBold' }}>{item.title}</Text>
              <Text style={{ color: colors.textMuted }}>{item.cuisine}</Text>
            </Pressable>
          ))}
        </View>
        <Field label="Length in minutes" value={duration} onChange={setDuration} placeholder="60" />
        <Field label="Co-host display names" value={cohosts} onChange={setCohosts} placeholder="Names or @usernames, separated by commas" suggest="person" fill="list" />
        <DeviceCheck />
        <Field label="Schedule" value={when} onChange={setWhen} placeholder="2026-10-30 18:00" />
        <Check on={adult} label="I am 18 or older" onPress={() => setAdult((value) => !value)} />
        <Check on={conduct} label="I will keep this about cooking" onPress={() => setConduct((value) => !value)} />
        <Button label="Go live now" loading={busy} disabled={!adult || !conduct} onPress={() => publish(true)} />
        <Button label="Schedule" variant="secondary" loading={busy} disabled={!adult || !conduct} onPress={() => publish(false)} />
        <Button label="Save draft" variant="secondary" loading={busy} disabled={!adult || !conduct} onPress={() => publish(false, true)} />
        {message ? <Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium' }}>{message}</Text> : null}
      </Status>
    </Page>
  );
}

function Field({ label, value, onChange, placeholder, suggest, fill, options }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; suggest?: 'food' | 'person' | 'any'; fill?: 'all' | 'list'; options?: string[] }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, fontFamily: 'Figtree_500Medium', fontSize: 17, paddingVertical: 8 }}
      />
      {suggest ? <Suggestions value={value} kind={suggest} fill={fill} options={options} onPick={onChange} /> : null}
    </View>
  );
}

function Chip({ label, on, onPress, disabled }: { label: string; on: boolean; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={on ? `${label}, selected` : label} accessibilityState={{ selected: on, disabled: !!disabled }} disabled={disabled} onPress={onPress} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: disabled ? colors.skeleton : on ? colors.accentFill : colors.surface, borderColor: colors.line, borderWidth: 1 }}>
      <Text style={{ color: disabled ? colors.textMuted : on ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold' }}>{label}</Text>
    </Pressable>
  );
}

function Check({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: colors.text, backgroundColor: on ? colors.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {on ? <Text style={{ color: colors.background, fontSize: 14 }}>✓</Text> : null}
      </View>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium' }}>{label}</Text>
    </Pressable>
  );
}
