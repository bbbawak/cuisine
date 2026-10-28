import React, { useState } from 'react';
import { Image, Pressable, Text, TextInput, View } from 'react-native';
import { chefApi, FoodImage } from '@/lib/chefApi';
import { Suggestions } from '@/features/menu/complete';
import { Page, Status, useLoad } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

export default function PhotosScreen() {
  const { colors } = useTheme();
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState('');
  const load = React.useCallback(() => chefApi.images(query.trim()), [query]);
  const { data, error, loading, reload } = useLoad(load);
  const images = data?.images || [];

  async function act(image: FoodImage, action: 'approve' | 'reject' | 'replace' | 'generate', url = '') {
    setBusy(image.id);
    try {
      await chefApi.reviewImage(image.id, action, url);
      reload();
    } finally {
      setBusy('');
    }
  }

  return (
    <Page title="Recipe photos" subtitle="The same approved picture is used everywhere a recipe appears. A picture stays hidden until it is approved.">
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search by dish"
        placeholderTextColor={colors.textMuted}
        style={{ height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, color: colors.text, backgroundColor: colors.surface, borderColor: colors.line, fontFamily: 'Figtree_400Regular', fontSize: 15 }}
      />
      <Suggestions value={query} kind="food" onPick={setQuery} />
      <Status loading={loading} error={error ? "Couldn't load photos." : ''} empty={!loading && !error && images.length === 0 ? 'No photos match that dish.' : ''} onRetry={reload}>
        {images.map((image) => (
          <PhotoRow key={image.id} image={image} busy={busy === image.id} onAct={act} />
        ))}
      </Status>
    </Page>
  );
}

function PhotoRow({
  image,
  busy,
  onAct,
}: {
  image: FoodImage;
  busy: boolean;
  onAct: (image: FoodImage, action: 'approve' | 'reject' | 'replace' | 'generate', url?: string) => void;
}) {
  const { colors } = useTheme();
  const [url, setUrl] = useState('');
  const shown = image.status === 'approved';
  return (
    <View style={{ backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, borderRadius: 22, overflow: 'hidden' }}>
      {image.url ? <Image source={{ uri: image.url }} style={{ width: '100%', aspectRatio: 4 / 3 }} /> : (
        <View style={{ width: '100%', aspectRatio: 4 / 3, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>No picture yet</Text>
        </View>
      )}
      <View style={{ padding: 14, gap: 8 }}>
        <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>{image.dish}</Text>
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_500Medium', fontSize: 13 }}>
          {image.cuisine} · {shown ? 'Shown to cooks' : 'Hidden'}{image.source ? ` · ${image.source}` : ''}
        </Text>
        {image.note ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 18 }}>{image.note}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Action label="Approve" disabled={busy || !image.url || image.source === 'generated'} onPress={() => onAct(image, 'approve')} />
          <Action label="Reject" disabled={busy} onPress={() => onAct(image, 'reject')} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={url}
            onChangeText={setUrl}
            placeholder="Photograph URL"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            style={{ flex: 1, height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, color: colors.text, borderColor: colors.line, fontFamily: 'Figtree_400Regular' }}
          />
          <Action label="Use URL" disabled={busy || !url.trim()} onPress={() => { onAct(image, 'replace', url.trim()); setUrl(''); }} />
        </View>
      </View>
    </View>
  );
}

function Action({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={{ height: 36, borderRadius: 18, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: disabled ? colors.surfaceSoft : colors.accentFill }}>
      <Text style={{ color: disabled ? colors.textMuted : colors.onAccent, fontFamily: 'Figtree_600SemiBold', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}
