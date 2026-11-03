import { Redirect } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Avatar, Pill, ProgressBar, Skeleton } from '@/kit/Bits';
import { Button, IconButton } from '@/kit/Button';
import { Card, RecipeCard } from '@/kit/Card';
import { Chip, ChipRow } from '@/kit/Chip';
import { SearchField, SegmentedControl, Stepper, TextField } from '@/kit/Fields';
import { Banner, ConfirmDialog, EmptyState, ErrorState, Sheet, useToast } from '@/kit/Feedback';
import { ThemeChoice, useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { type } from '@/theme/typography';

// The component gallery is a development tool and is not part of the released app.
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

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: space.screen, paddingTop: 64, gap: space.section, paddingBottom: 140 }}>
      <Text style={[type.display, { color: colors.text }]}>Components</Text>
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
      <Button label="Primary" onPress={() => toast.success('Saved.')} />
      <Button label="Secondary" variant="secondary" onPress={() => setSheet(true)} />
      <Button label="Destructive" variant="destructive" onPress={() => setDialog(true)} />
      <Button label="Not available yet" disabled />
      <Button label="Loading" loading />
      <IconButton icon="heart-outline" label="Like" onPress={() => toast.error("Couldn't save.", () => toast.success('Saved.'))} />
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
      <RecipeCard title="Jollof Rice" description="Tomato rice with peppers." minutes={50} servings={6} difficulty="Medium" author="ChefBuddy" />
      <RecipeCard variant="row" title="Ndole" description="Bitter greens with groundnuts." minutes={70} servings={4} difficulty="Medium" />
      <Banner message="You're offline. Some features may be limited." />
      <EmptyState icon="restaurant-outline" message="Your kitchen list is empty." actionLabel="Add by photo" />
      <ErrorState message="Couldn't load recipes." onRetry={() => toast.success('Trying again.')} />
      <Skeleton height={18} />
      <Skeleton height={120} />
      <Avatar name="Nala" />
      <Pill label="Expires tomorrow" tone="warning" />
      <Pill label="Expired Oct 11" tone="error" />
      <Pill label="In kitchen" tone="success" />
      <ProgressBar progress={0.4} label="4 of 12 badges" />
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
