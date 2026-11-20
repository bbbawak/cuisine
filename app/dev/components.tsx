import { Redirect } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Avatar, Pill, ProgressBar, Skeleton } from '@/kit/Bits';
import { Button, IconButton } from '@/kit/Button';
import { Card, RecipeCard } from '@/kit/Card';
import { Chip, ChipRow } from '@/kit/Chip';
import { SearchField, SegmentedControl, Stepper, TextField } from '@/kit/Fields';
import { Banner, ConfirmDialog, EmptyState, ErrorState, Sheet, useToast } from '@/kit/Feedback';
import { ActionButton, ChefCompanion, ChefVoiceMeter, FindingLoader, PremiumTabs, SoftIconButton, type ChefVoiceState } from '@/kit/Premium';
import { ThemeChoice, useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { type } from '@/theme/typography';

// Development-only gallery for the shared Cuisine kit. Demo actions never mutate user data.
export default function ComponentGalleryRoute() {
  return __DEV__ ? <ComponentGallery /> : <Redirect href="/home" />;
}

function ComponentGallery() {
  const { colors, choice, setChoice } = useTheme();
  const toast = useToast();
  const [query, setQuery] = useState('jollof');
  const [name, setName] = useState('');
  const [days, setDays] = useState(3);
  const [chip, setChip] = useState('Vegan');
  const [sheet, setSheet] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [tab, setTab] = useState<'discover' | 'recipes' | 'collections'>('discover');
  const [voice, setVoice] = useState<ChefVoiceState>('listening');
  const [saved, setSaved] = useState(false);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: space.screen, paddingTop: 64, gap: space.section, paddingBottom: 140 }}>
      <Text style={[type.display, { color: colors.text }]}>Cuisine UI</Text>
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 22 }}>
        Interactive previews of component behavior and visual direction. Development only.
      </Text>

      <SegmentedControl<ThemeChoice>
        label="Gallery theme"
        value={choice}
        onChange={setChoice}
        options={[
          { value: 'system', label: 'System' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]}
      />

      <View style={{ gap: 16 }}>
        <Text style={[type.section, { color: colors.text }]}>Premium navigation tabs</Text>
        <PremiumTabs
          value={tab}
          onChange={setTab}
          options={[
            { value: 'discover', label: 'Discover', detail: 'Explore dishes from around the world.' },
            { value: 'recipes', label: 'Recipes', detail: 'Cook with clear steps and pantry awareness.' },
            { value: 'collections', label: 'Collections', detail: 'Save and organize what you love.' },
          ]}
        />
      </View>

      <View style={{ gap: 12 }}>
        <Text style={[type.section, { color: colors.text }]}>Beautiful interactive buttons</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <ActionButton label="Start cooking" icon="arrowOut" onPress={() => toast.success('Cooking started.')} />
          <ActionButton label="Save recipe" variant="secondary" icon="bookmark" onPress={() => { setSaved((value) => !value); toast.success(saved ? 'Removed.' : 'Recipe saved.'); }} />
          <SoftIconButton icon="heart" label="Favorite" active={saved} onPress={() => setSaved((value) => !value)} />
          <Button label="Primary" fill={false} icon="arrowOut" onPress={() => toast.success('Saved.')} />
          <Button label="Secondary" variant="secondary" fill={false} onPress={() => setSheet(true)} />
          <Button label="Ghost" variant="ghost" fill={false} />
          <Button label="Destructive" variant="destructive" fill={false} onPress={() => setDialog(true)} />
          <Button label="Loading" loading fill={false} />
          <IconButton icon="heart-outline" label="Like" onPress={() => toast.error("Couldn't save.", () => toast.success('Saved.'))} />
        </View>
      </View>

      <View style={{ gap: 12 }}>
        <Text style={[type.section, { color: colors.text }]}>Loading and feedback</Text>
        <FindingLoader label="Finding something delicious…" stage="Searching" stages={['Searching', 'Preparing']} />
        <FindingLoader label="Preparing recipe details…" progress={0.62} stage="Preparing" stages={['Searching', 'Preparing']} />
        <Skeleton height={18} />
        <Skeleton height={120} />
        <ProgressBar progress={0.4} label="4 of 12 badges" />
      </View>

      <View style={{ gap: 12 }}>
        <Text style={[type.section, { color: colors.text }]}>Living AI Chef</Text>
        <PremiumTabs
          value={voice}
          onChange={setVoice}
          showDetail={false}
          options={[
            { value: 'idle', label: 'Idle' },
            { value: 'listening', label: 'Listening' },
            { value: 'thinking', label: 'Thinking' },
            { value: 'speaking', label: 'Speaking' },
            { value: 'paused', label: 'Paused' },
            { value: 'error', label: 'Error' },
          ]}
        />
        <ChefVoiceMeter state={voice} />
        <ChefCompanion
          title="Eru"
          line="I've got you. Want me to walk you through the ingredients or jump straight into cooking?"
          state={voice}
          micOn={voice === 'listening' || voice === 'speaking'}
          onMic={() => setVoice((current) => (current === 'listening' ? 'idle' : 'listening'))}
          onPause={() => setVoice('paused')}
          onMute={() => setVoice('muted')}
          onClose={() => setVoice('idle')}
        />
      </View>

      <View style={{ gap: 12 }}>
        <Text style={[type.section, { color: colors.text }]}>Recipe cards</Text>
        <RecipeCard
          variant="featured"
          title="Eru"
          description="Cameroonian greens with smoked fish and crayfish."
          minutes={75}
          ingredients={12}
          category="Cameroon"
          imageUrl={null}
          saved={saved}
          onSave={() => setSaved((value) => !value)}
          onPress={() => toast.success('Open recipe.')}
        />
        <RecipeCard title="Jollof Rice" description="Tomato rice with peppers." minutes={50} servings={6} difficulty="Medium" author="Cuisine" category="West Africa" onPress={() => undefined} />
        <RecipeCard variant="compact" title="Ndole" description="Bitter greens with groundnuts." minutes={70} servings={4} difficulty="Medium" onPress={() => undefined} />
      </View>

      <ChipRow>
        <Chip label="Vegan" selected={chip === 'Vegan'} onPress={() => setChip('Vegan')} />
        <Chip label="Thai" selected={chip === 'Thai'} onPress={() => setChip('Thai')} onRemove={() => setChip('Vegan')} />
      </ChipRow>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search recipes, cuisines, diets..." />
      <TextField label="Name" value={name} onChangeText={setName} error={name.length === 0 ? 'Item name is required.' : undefined} />
      <Stepper label="Days" value={days} onChange={setDays} />
      <Card>
        <View style={{ padding: 16 }}>
          <Text style={[type.body, { color: colors.text }]}>A surface card.</Text>
        </View>
      </Card>
      <Banner message="You're offline. Some features may be limited." />
      <EmptyState icon="restaurant-outline" message="Your kitchen list is empty." actionLabel="Add by photo" />
      <ErrorState message="Couldn't load recipes." onRetry={() => toast.success('Trying again.')} />
      <Avatar name="Nala" />
      <Pill label="Expires tomorrow" tone="warning" />
      <Pill label="Expired Oct 11" tone="error" />
      <Pill label="In kitchen" tone="success" />
      <Sheet visible={sheet} title="Save to a cookbook folder" onClose={() => setSheet(false)}>
        <Button label="Weeknight" onPress={() => { setSheet(false); toast.success('Saved to Weeknight'); }} />
      </Sheet>
      <ConfirmDialog
        visible={dialog}
        title="Are you sure you want to remove this item?"
        body="Spinach"
        confirmLabel="Remove"
        destructive
        onConfirm={() => { setDialog(false); toast.success('Removed.'); }}
        onCancel={() => setDialog(false)}
      />
    </ScrollView>
  );
}
