import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi, Recipe } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { LibraryRecipe, libraryApi } from '@/lib/library';
import { saveStudioYou, studioApi, studioYou } from '@/lib/studio';
import { Suggestions } from '@/features/menu/complete';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

type Section = 'Recipes' | 'Videos' | 'Replays' | 'Saved';

function linesOf(value: string) {
  return value.split('\n').map((line) => line.trim()).filter(Boolean);
}

function parseIngredient(line: string) {
  const parts = line.split(/\s+/);
  if (parts.length < 2 || !/^\d/.test(parts[0])) return null;
  if (parts.length === 2) return { amount: parts[0], unit: '', name: parts[1] };
  return { amount: parts[0], unit: parts[1], name: parts.slice(2).join(' ') };
}

export default function LibraryScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const [section, setSection] = useState<Section>('Recipes');
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [minutes, setMinutes] = useState('40');
  const [servings, setServings] = useState('4');
  const [ingredientText, setIngredientText] = useState('');
  const [stepText, setStepText] = useState('');
  const [privacy, setPrivacy] = useState<LibraryRecipe['privacy']>('private');
  const [image, setImage] = useState('');
  const [adult, setAdult] = useState(false);
  const [conduct, setConduct] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const load = React.useCallback(async () => {
    const you = await studioYou();
    const [library, savedIds, catalog, trust] = await Promise.all([
      libraryApi.list(you),
      kitchen.saved(),
      chefApi.recipes(),
      kitchen.trust(),
    ]);
    return { you, recipes: library.recipes, saved: catalog.recipes.filter((item) => savedIds.includes(item.id)), trust };
  }, []);
  const { data, error, loading, reload } = useLoad(load);
  const you = data?.you;
  const mine = (data?.recipes || []).filter((item) => item.ownerId === you?.id);
  const shared = (data?.recipes || []).filter((item) => item.ownerId !== you?.id);

  React.useEffect(() => {
    if (!data) return;
    if (data.you.name) setName(data.you.name);
    setAdult(data.trust.adult);
    setConduct(data.trust.conduct);
  }, [data]);

  async function pickPhoto() {
    if (typeof document === 'undefined') {
      setMessage('Add a photo from the browser.');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
        setMessage('Choose a JPEG, PNG, or WebP photo.');
        return;
      }
      if (file.size > 120000) {
        setMessage('Use a photo under 120 KB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => setImage(String(reader.result || ''));
      reader.readAsDataURL(file);
    };
    input.click();
  }

  async function publish() {
    if (!you) return;
    const display = name.trim();
    if (!display) {
      setMessage('Add a display name. Not your legal name.');
      return;
    }
    const ingredients = linesOf(ingredientText).map(parseIngredient);
    if (ingredients.some((item) => !item)) {
      setMessage('Start each ingredient with an amount, such as 2 cups rice.');
      return;
    }
    const steps = linesOf(stepText);
    setBusy(true);
    setMessage('');
    try {
      const savedYou = await saveStudioYou(display);
      await libraryApi.save(savedYou, {
        title,
        cuisine,
        minutes: Number(minutes) || 0,
        servings: Number(servings) || 4,
        ingredients: ingredients.filter(Boolean) as LibraryRecipe['ingredients'],
        steps,
        privacy,
        image,
        description: '',
      });
      setTitle('');
      setIngredientText('');
      setStepText('');
      setImage('');
      setPrivacy('private');
      setMessage(privacy === 'private' ? 'Saved in your library. Only you can open it.' : 'Saved. Others can open it only while this server is running, and a copy stays on this device.');
      reload();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not save the recipe.');
    } finally {
      setBusy(false);
    }
  }

  async function host(recipe: LibraryRecipe) {
    if (!you || !name.trim()) {
      setMessage('Save a display name before hosting.');
      return;
    }
    if (!adult || !conduct) {
      setMessage('Confirm you are 18 or older and will keep the session about cooking.');
      return;
    }
    setBusy(true);
    try {
      const savedYou = await saveStudioYou(name.trim());
      await kitchen.saveTrust({ adult: true, conduct: true });
      const body = await studioApi.create({
        title: `Cook ${recipe.title} together`,
        description: 'A Cook Together session from your library.',
        recipeId: 'library',
        cuisine: recipe.cuisine,
        hostName: savedYou.name,
        hostId: savedYou.id,
        visibility: 'public',
        draft: true,
        goLive: false,
        adult: true,
        conduct: true,
        guide: { title: recipe.title, servings: recipe.servings, ingredients: recipe.ingredients, steps: recipe.steps },
      });
      router.push(`/studio/${body.session.code}`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not start the session.');
    } finally {
      setBusy(false);
    }
  }

  const privacyNote = privacy === 'private'
    ? 'Only you can open this. It will not appear on Community.'
    : privacy === 'followers'
      ? 'Only people who follow this display name can open it.'
      : 'Anyone can open it from Community while this server is running.';

  return (
    <Page title="Your library" subtitle="Recipes you write, with a choice about who can open them. Cooking videos and replays are separate and are not available yet.">
      <Status loading={loading} error={error ? "Couldn't load your library." : ''} onRetry={reload}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(['Recipes', 'Videos', 'Replays', 'Saved'] as Section[]).map((item) => (
            <Pressable key={item} accessibilityRole="button" onPress={() => setSection(item)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: section === item ? colors.accentFill : colors.surface, borderColor: colors.line, borderWidth: 1 }}>
              <Text style={{ color: section === item ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold' }}>{item}</Text>
            </Pressable>
          ))}
        </View>
        {section === 'Videos' ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Cooking videos are not available yet. There is no video storage, and a video is not turned into a recipe.</Text> : null}
        {section === 'Replays' ? <Text style={{ color: colors.textMuted, lineHeight: 20 }}>Cooking replays are not available yet. Cook Together does not record, so there is nothing to save after a session.</Text> : null}
        {section === 'Saved' ? (
          <View style={{ gap: 8 }}>
            {(data?.saved || []).length ? data?.saved.map((item: Recipe) => (
              <Button key={item.id} label={item.title} variant="secondary" onPress={() => router.push(`/home/recipe/${item.id}`)} />
            )) : <Text style={{ color: colors.textMuted }}>Recipes you save from the catalog show up here.</Text>}
          </View>
        ) : null}
        {section === 'Recipes' ? (
          <View style={{ gap: 12 }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Write a recipe</Text>
            <Field label="Display name" value={name} onChange={setName} placeholder="Not your legal name" />
            <Field label="Title" value={title} onChange={setTitle} placeholder="Sunday beans" suggest="food" />
            <Field label="Cuisine" value={cuisine} onChange={setCuisine} placeholder="Cameroonian" suggest="cuisine" />
            <Field label="Minutes" value={minutes} onChange={setMinutes} placeholder="40" />
            <Field label="Servings" value={servings} onChange={setServings} placeholder="4" />
            <Field label="Ingredients, one per line" value={ingredientText} onChange={setIngredientText} placeholder={'2 cups beans\n1 onion'} multiline />
            <Field label="Steps, one per line" value={stepText} onChange={setStepText} placeholder="Cover the beans with water and boil them until they are soft." multiline />
            <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>Who can open this?</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {([['private', 'Private'], ['followers', 'Followers'], ['public', 'Public']] as const).map(([key, label]) => (
                <Pressable key={key} accessibilityRole="button" onPress={() => setPrivacy(key)} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, backgroundColor: privacy === key ? colors.accentFill : colors.surface, borderColor: colors.line, borderWidth: 1 }}>
                  <Text style={{ color: privacy === key ? colors.onAccent : colors.text, fontFamily: 'Figtree_600SemiBold' }}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={{ color: colors.textMuted, lineHeight: 20 }}>{privacyNote}</Text>
            {image ? <Image source={{ uri: image }} style={{ width: '100%', height: 160, borderRadius: 16 }} /> : null}
            <Button label={image ? 'Replace photo' : 'Add a photo'} variant="secondary" onPress={pickPhoto} />
            <Button label={busy ? 'Saving…' : 'Save recipe'} onPress={publish} />
            {message ? <Text style={{ color: colors.text }}>{message}</Text> : null}
            <Check on={adult} label="I am 18 or older" onPress={() => setAdult((value) => !value)} />
            <Check on={conduct} label="I will keep a Cook Together session about cooking" onPress={() => setConduct((value) => !value)} />
            <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>My recipes</Text>
            {mine.length ? mine.map((item) => (
              <View key={item.id} style={{ gap: 6, backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 12 }}>
                {item.image ? <Image source={{ uri: item.image }} style={{ width: '100%', height: 140, borderRadius: 12 }} /> : null}
                <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>{item.title}</Text>
                <Text style={{ color: colors.textMuted }}>{item.privacy === 'private' ? 'Private' : item.privacy === 'followers' ? 'Followers' : 'Public'}{item.onDeviceOnly ? ' · on this device only' : ''} · {item.cuisine || 'Home cooking'}</Text>
                {item.ingredients.map((food) => <Text key={food.name} style={{ color: colors.text }}>{food.amount} {food.unit} {food.name}</Text>)}
                {item.steps.map((step, index) => <Text key={step} style={{ color: colors.text, lineHeight: 20 }}>{index + 1}. {step}</Text>)}
                <Button label="Host Cook Together" variant="secondary" onPress={() => host(item)} />
                <Button label="Remove from my library" variant="secondary" onPress={() => you && libraryApi.remove(you, item.id).then(reload).catch((err) => setMessage(err instanceof Error ? err.message : 'Could not remove it.'))} />
              </View>
            )) : <Text style={{ color: colors.textMuted }}>Recipes you save appear here.</Text>}
            {shared.length ? <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 18 }}>Shared with you</Text> : null}
            {shared.map((item) => (
              <View key={item.id} style={{ gap: 4 }}>
                <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>{item.title}</Text>
                <Text style={{ color: colors.textMuted }}>{item.ownerName} · {item.privacy === 'public' ? 'Public' : 'Followers'}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </Status>
    </Page>
  );
}

function Field({ label, value, onChange, placeholder, multiline, suggest }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; multiline?: boolean; suggest?: 'food' | 'cuisine' }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold' }}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.textMuted} multiline={multiline} style={{ color: colors.text, borderBottomColor: colors.line, borderBottomWidth: 1, fontFamily: 'Figtree_500Medium', fontSize: 16, paddingVertical: 8, minHeight: multiline ? 72 : undefined }} />
      {suggest ? <Suggestions value={value} kind={suggest} onPick={onChange} /> : null}
    </View>
  );
}

function Check({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
      <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>{on ? '✓' : '○'}</Text>
      <Text style={{ color: colors.text, flex: 1 }}>{label}</Text>
    </Pressable>
  );
}
