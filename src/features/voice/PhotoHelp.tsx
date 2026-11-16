import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { useTheme } from '@/theme/ThemeProvider';
import { pickPhoto } from '@/lib/photo';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

// Stage 3: the cook shares one photo for one question. Nothing is shared until they choose a photo, the photo is not kept
// on the device by this screen or by the server, and the answer describes the picture. It never says food is done or safe.
type Answer = { ok: boolean; answer: string; notes: string[] };

export function PhotoHelp({ title, stepText }: { title: string; stepText: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Answer | null>(null);

  async function share() {
    if (busy) return;
    setBusy(true); setError(''); setResult(null);
    try {
      const picked = await pickPhoto(3.5 * 1024 * 1024);
      if (!picked) return;
      if ('error' in picked) { setError(picked.error); return; }
      const out = await requestJson<Answer>(`${getApiUrl()}/api/chef/photo`, { method: 'POST', body: JSON.stringify({ image: picked.image, question: question.trim(), title, step: stepText }) }, 'The photo could not be read. Use the written step and a food thermometer.', 30000);
      setResult(out);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '';
      setError(/sign in/i.test(message) ? 'Photo help needs an account, because it is a paid service. Sign in to share a photo. Nothing was sent.' : message || 'The photo could not be read. Use the written step and a food thermometer.');
    } finally { setBusy(false); }
  }

  return (
    <View style={{ gap: 8 }}>
      <Button label={open ? 'Hide photo help' : 'Share a photo of your food'} variant="secondary" accessibilityState={{ expanded: open }} onPress={() => setOpen((value) => !value)} />
      {open ? <View style={{ gap: 10, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
        <Text style={{ color: colors.textMuted, lineHeight: 20 }}>You choose one photo for one question. It is sent to be described and is not saved by Cuisine. It can describe what is visible. It cannot tell you that food is done or safe: use a food thermometer for that.</Text>
        <TextInput accessibilityLabel="What do you want to know about the photo?" value={question} onChangeText={(value) => setQuestion(value.slice(0, 300))} placeholder="For example: is the sauce thick enough?" placeholderTextColor={colors.textMuted} style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, color: colors.text }} />
        <Button label={busy ? 'Reading the photo…' : 'Choose a photo and ask'} disabled={busy} onPress={() => { void share(); }} />
        {error ? <Text accessibilityRole="alert" style={{ color: colors.error, lineHeight: 20 }}>{error}</Text> : null}
        {result ? <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', lineHeight: 22 }}>{result.answer}</Text>
          {result.notes.map((note) => <Text key={note} style={{ color: colors.textMuted, lineHeight: 20 }}>{note}</Text>)}
        </View> : null}
      </View> : null}
    </View>
  );
}
