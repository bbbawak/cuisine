import { DeviceCheck } from '@/features/studio/DeviceCheck';
import { ServiceReadiness } from '@/features/studio/ServiceReadiness';
import { CookTogetherCamera, type CookCameraLayout } from '@/features/cook/CookTogetherCamera';
import { LiveCameraPreview } from '@/features/cook/LiveCameraPreview';
import { ResultPager, useResultPage } from '@/kit/ResultPager';
import { searchCatalog } from '../../shared/catalog-search';
import { loadPublishedCatalog } from '@/lib/catalog';
import { RecipeLookup } from '@/features/search/RecipeLookup';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi, Recipe } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { saveStudioYou, studioApi, studioYou } from '@/lib/studio';
import { Suggestions } from '@/features/menu/complete';
import { DishPhoto, Page, Status, useLoad } from '@/features/menu/ui';
import { formatMinutes } from '@/lib/time';
import { useTheme } from '@/theme/ThemeProvider';
import { DestinationHeading } from '@/kit/DestinationHeading';
import { Rise } from '@/kit/Motion';

export default function HostStudioScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ recipe?: string; cohost?: string }>();
  const presetApplied = React.useRef(false);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [guests, setGuests] = useState('');
  const [cohosts, setCohosts] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'followers' | 'invite'>('invite');
  const [cameraLayout, setCameraLayout] = useState<CookCameraLayout>('together');
  const [recipeId, setRecipeId] = useState('');
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Recipe | null>(null);
  const [adult, setAdult] = useState(false);
  const [conduct, setConduct] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const load = React.useCallback(async () => {
    const [you, recipes, trust] = await Promise.all([studioYou(), loadPublishedCatalog(), kitchen.trust()]);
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
    setQuery(match.title);
    setTitle((current) => current || `Cook ${match.title} together`);
  }, [data, params.recipe, params.cohost]);

  const typed = query.trim();
  const localMatches = typed ? searchCatalog(data?.recipes || [], { q: typed }).recipes : [];
  const recipePage = useResultPage(localMatches, 8, typed);
  const picked = (chosen && chosen.id === recipeId ? chosen : null) || (data?.recipes || []).find((item) => item.id === recipeId);

  function chooseRecipe(item: Recipe) {
    setChosen(item);
    setRecipeId(item.id);
    setQuery(item.title);
    setTitle((current) => {
      const written = current.trim();
      if (!written || /^Cook .+ together$/.test(written)) return `Cook ${item.title} together`;
      return current;
    });
  }

  async function publish() {
    if (!data) return;
    const display = name.trim();
    if (!display) {
      setMessage('Add the name guests will see. It does not have to be your legal name.');
      return;
    }
    if (!picked) {
      setMessage('Choose a recipe.');
      return;
    }
    const roomTitle = title.trim() || `Cook ${picked.title} together`;
    if (!adult || !conduct) {
      setMessage('Confirm both lines before hosting.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const you = await saveStudioYou(display);
      await kitchen.saveTrust({ adult: true, conduct: true });
      const body = await studioApi.create({
        title: roomTitle,
        description: '',
        recipeId: picked.id,
        cuisine: picked.cuisine,
        language: 'English',
        hostName: you.name,
        hostId: you.id,
        visibility,
        stageCap: 4,
        guestsCanInvite: false,
        chat: true,
        stageOpen: true,
        goLive: true,
        draft: false,
        startsAt: '',
        duration: 60,
        adult: true,
        conduct: true,
        recording: false,
      });
      if (visibility === 'invite') {
        const named = (value: string) => value.split(',').map((item) => item.trim()).filter(Boolean);
        const cohostNames = named(cohosts);
        const guestNames = named(guests).filter((person) => !cohostNames.some((item) => item.toLowerCase() === person.toLowerCase()));
        for (const person of guestNames) {
          await studioApi.invite(body.session.code, you, person, 'viewer');
        }
        for (const person of cohostNames) {
          await studioApi.invite(body.session.code, you, person, 'cohost');
        }
      }
      router.replace(`/studio/${body.session.code}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not create the session.');
    } finally {
      setBusy(false);
    }
  }

  const visibilityNote = visibility === 'invite'
    ? 'Invite only. Name who can join, then copy the link or share it with them.'
    : visibility === 'followers'
      ? 'Private. People who follow you can find and join. No named invite.'
      : 'Public. Anyone can watch and join.';

  return (
    <Page title="Host a cooking room" bare>
      <Rise><DestinationHeading tone="feature" icon="users" kicker="Cook Together" title="Host a cooking room" detail="Pick a recipe, then choose who can join." /></Rise>
      <ServiceReadiness/>
      <DeviceCheck/>
      <Status loading={loading} error={error ? "Couldn't load recipes." : ''} onRetry={reload}>
        <Text style={heading(colors.text)}>1. What are you cooking?</Text>
        <Field label="Recipe" value={query} onChange={(value) => { setQuery(value); setRecipeId(''); setChosen(null); }} placeholder="Search for the recipe you want to cook" />
        {typed && localMatches.length ? (
          <View style={{ gap: 8 }}>
            <ResultPager page={recipePage} label="hosting recipes" />
            {recipePage.items.map((item: Recipe) => {
              const on = recipeId === item.id;
              return (
                <Pressable key={item.id} accessibilityRole="radio" aria-checked={on} accessibilityState={{ checked: on }} onPress={() => chooseRecipe(item)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 16, borderWidth: 1, borderColor: on ? colors.accentFill : colors.line, backgroundColor: on ? colors.accentSoft : colors.surface }}>
                  <DishPhoto small recipe={item} style={{ width: 48, height: 48, borderRadius: 12 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{item.title}</Text>
                    <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>{[item.cuisine, formatMinutes(item.minutes)].filter(Boolean).join(' · ')}</Text>
                  </View>
                  {on ? <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>✓</Text> : null}
                </Pressable>
              );
            })}
          </View>
        ) : typed ? <RecipeLookup query={typed} onQuery={(value) => { setQuery(value); setRecipeId(''); setChosen(null); }} onPick={chooseRecipe} actionLabel="Choose" label="Recipes" /> : <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular' }}>Matches show here as you type.</Text>}

        <Text style={heading(colors.text)}>Your room</Text>
        <Field label="Room name" value={title} onChange={setTitle} placeholder={picked ? `Cook ${picked.title} together` : 'Choose a recipe first'} />
        {name.trim() ? null : <Field label="Your display name" value={name} onChange={setName} placeholder="What guests see" />}
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>Who can join?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([['invite', 'Invite only'], ['followers', 'Private'], ['public', 'Public']] as const).map(([key, label]) => (
            <Chip key={key} label={label} on={visibility === key} onPress={() => setVisibility(key)} />
          ))}
        </View>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14 }}>{visibilityNote}</Text>
        {visibility === 'invite' ? (
          <>
            <Field label="Invite to join" value={guests} onChange={setGuests} placeholder="Names or @usernames" suggest="person" fill="list" />
            <Field label="Co-hosts" value={cohosts} onChange={setCohosts} placeholder="Names or @usernames" suggest="person" fill="list" />
          </>
        ) : null}
        <Text style={heading(colors.text)}>Camera layout</Text>
        <CookTogetherCamera
          layout={cameraLayout}
          onLayout={setCameraLayout}
          preview={<LiveCameraPreview />}
          step={picked ? <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Cooking {picked.title}</Text> : <Text style={{ color: colors.textMuted }}>Pick a recipe to preview the step panel.</Text>}
          timer={<Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>Timer appears when the room is live · layout: {cameraLayout}</Text>}
        />
        <Check on={adult} label="I am 18 or older" onPress={() => setAdult((value) => !value)} />
        <Check on={conduct} label="I'll keep this room about cooking" onPress={() => setConduct((value) => !value)} />
        {!picked ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium' }}>Choose a recipe, then go live.</Text> : null}
        <Button label="Go live now" loading={busy} disabled={!adult || !conduct} onPress={publish} />
        {message ? <Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium' }}>{message}</Text> : null}
      </Status>
    </Page>
  );
}

function heading(color: string) {
  return { color, fontFamily: 'Figtree_700Bold', fontSize: 21, marginTop: 4 } as const;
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
    <Pressable accessibilityRole="checkbox" accessibilityLabel={label} aria-checked={on} accessibilityState={{ checked: on }} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: colors.text, backgroundColor: on ? colors.text : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {on ? <Text style={{ color: colors.background, fontSize: 14 }}>✓</Text> : null}
      </View>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_500Medium' }}>{label}</Text>
    </Pressable>
  );
}
