import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Button } from '@/kit/Button';
import { useTheme } from '@/theme/ThemeProvider';
import { pickPhoto } from '@/lib/photo';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';
import type { Criteria } from '../../../shared/readiness';

// Show Chef: the cook decides to share ONE photo for ONE question.
// - Nothing opens a camera on its own. The camera or the library opens only from a button the cook presses here.
// - The photo is previewed first, and is sent only after the cook presses "Send this photo". Cancel throws it away.
// - The photo is read once. It is not saved by this screen or by the server, and the app keeps only coded answers and a short summary.
// - The answer separates what is visible from what Chef infers and what a photo cannot show. It never says food is done or safe.

export type ShowChefAnswer = {
  ok: boolean; observed: string[]; inferred: string[]; uncertain: string[]; followUp: string; nextChecks: string[]; notFood: boolean;
  entries: { id: string; option: string; source: 'image' }[];
  verdict: { verdict: string; label: string; reasons: string[]; safetyNote: string; nextQuestion: string } | null;
  answer: string; notes: string[]; usage?: { promptTokens: number; completionTokens: number }; ms?: number;
};

export type ShowChefProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject?: string;
  recipeId: string;
  title: string;
  stepIndex: number;
  stepText: string;
  criteria: Criteria | null;
  evidence: { observations: { id: string; option: string; at?: number }[]; temperatures: { c: number; at?: number }[] };
  elapsedSeconds: () => number;
  timerFinished: boolean;
  onResult: (answer: ShowChefAnswer) => void;
};

type Picked = { image: string; bytes: number };

export function ShowChef(props: ShowChefProps) {
  const { colors } = useTheme();
  const { open, onOpenChange } = props;
  const [question, setQuestion] = useState('');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ShowChefAnswer | null>(null);
  const [consented, setConsented] = useState(false);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);
  // A new step is a new question. The old photo and answer do not carry over.
  useEffect(() => { setPicked(null); setResult(null); setError(''); setConsented(false); }, [props.stepIndex, props.recipeId]);

  const choose = async (camera: boolean) => {
    if (busy) return;
    setError(''); setResult(null);
    try {
      const out = await pickPhoto(3.5 * 1024 * 1024, { camera });
      if (!out || !mounted.current) return;
      if ('error' in out) { setError(out.error); return; }
      setPicked(out);
    } catch { setError('The photo could not be opened. Nothing was sent.'); }
  };

  const send = async () => {
    if (!picked || !consented || busy) return;
    setBusy(true); setError('');
    try {
      const out = await requestJson<ShowChefAnswer>(`${getApiUrl()}/api/chef/photo`, {
        method: 'POST',
        body: JSON.stringify({
          consent: true, image: picked.image, question: question.trim(), recipeId: props.recipeId, stepIndex: props.stepIndex, title: props.title, step: props.stepText,
          observations: props.evidence.observations.slice(-20), temperatures: props.evidence.temperatures.slice(-12), elapsedSeconds: props.elapsedSeconds(), timerFinished: props.timerFinished,
        }),
      }, 'The photo could not be read. Use the written step and a food thermometer.', 30000);
      if (!mounted.current) return;
      setResult(out);
      setPicked(null); setConsented(false);
      props.onResult(out);
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : '';
      if (mounted.current) setError(/sign in|account/i.test(message) ? 'Show Chef needs an account, because reading a photo is a paid service. Sign in to share a photo. Nothing was sent.' : message || 'The photo could not be read. Use the written step and a food thermometer.');
    } finally { if (mounted.current) setBusy(false); }
  };

  const section = (label: string, lines: string[], tone = colors.text) => (lines.length ? (
    <View style={{ gap: 3 }}>
      <Text accessibilityRole="header" style={{ color: colors.textMuted, fontFamily: 'Figtree_700Bold', fontSize: 12, letterSpacing: 0.4, textTransform: 'uppercase' }}>{label}</Text>
      {lines.map((line) => <Text key={line} style={{ color: tone, lineHeight: 21, fontSize: 14 }}>{line}</Text>)}
    </View>
  ) : null);

  const cameraNote = Platform.OS === 'web' ? 'Your browser may ask to use the camera when you press Take a photo.' : 'Your phone will ask for camera access when you press Take a photo.';

  return (
    <View style={{ gap: 8 }}>
      <Button label={open ? 'Hide Show Chef' : 'Show Chef'} variant="secondary" accessibilityState={{ expanded: open }} onPress={() => onOpenChange(!open)} />
      {open ? (
        <View accessibilityLabel="Show Chef" style={{ gap: 12, padding: 14, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface }}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Show Chef</Text>
          {props.subject ? <Text style={{ color: colors.text, lineHeight: 20 }}>Chef asked to see: {props.subject}.</Text> : null}
          <View style={{ gap: 6, padding: 10, borderRadius: 12, backgroundColor: colors.surfaceSoft }}>
            <Text style={{ color: colors.text, fontFamily: 'Figtree_600SemiBold', lineHeight: 20 }}>Your camera is off. It stays off until you press a button below.</Text>
            <Text style={{ color: colors.textMuted, lineHeight: 19, fontSize: 13 }}>You choose one photo for one question. It is sent once to be described, then dropped: Cuisine does not save it. Chef can describe what is visible. A photo cannot show that food is cooked inside, safe to eat, or free of allergens. {cameraNote}</Text>
          </View>
          <TextInput accessibilityLabel="What do you want Chef to look at?" value={question} onChangeText={(value) => setQuestion(value.slice(0, 300))} placeholder="For example: is the sauce thick enough?" placeholderTextColor={colors.textMuted}
            style={{ minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line, color: colors.text }} />

          {!picked ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Button label="Take a photo" disabled={busy} onPress={() => { void choose(true); }} />
              <Button label="Choose a photo" variant="secondary" disabled={busy} onPress={() => { void choose(false); }} />
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              <Image accessibilityLabel="The photo you are about to send" source={{ uri: picked.image }} style={{ width: 120, height: 120, borderRadius: 12, backgroundColor: colors.surfaceSoft }} resizeMode="cover" />
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consented }} onPress={() => setConsented((value) => !value)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', minHeight: 44 }}>
                <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: consented ? colors.accentFill : colors.line, backgroundColor: consented ? colors.accentFill : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {consented ? <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold' }}>✓</Text> : null}
                </View>
                <Text style={{ flex: 1, color: colors.text, lineHeight: 20 }}>I choose to send this one photo to Chef.</Text>
              </Pressable>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Button label={busy ? 'Reading the photo…' : 'Send this photo'} disabled={!consented || busy} onPress={() => { void send(); }} />
                <Button label="Discard photo" variant="secondary" disabled={busy} onPress={() => { setPicked(null); setConsented(false); }} />
              </View>
            </View>
          )}

          {error ? <Text accessibilityRole="alert" style={{ color: colors.error, lineHeight: 20 }}>{error}</Text> : null}

          {result ? (
            <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
              {result.notFood ? <Text style={{ color: colors.text, lineHeight: 21, fontFamily: 'Figtree_600SemiBold' }}>{result.answer}</Text> : null}
              {section('What I can see', result.observed)}
              {section('What I think', result.inferred)}
              {section('What I cannot tell', result.uncertain, colors.textMuted)}
              {section('Check next', [...(result.followUp ? [result.followUp] : []), ...result.nextChecks].filter((line, index, all) => all.indexOf(line) === index))}
              {result.verdict ? (
                <View style={{ gap: 4, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line }}>
                  <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Step check: {result.verdict.label}</Text>
                  {result.verdict.reasons.slice(0, 2).map((line) => <Text key={line} style={{ color: colors.text, lineHeight: 20, fontSize: 14 }}>{line}</Text>)}
                  {result.verdict.safetyNote ? <Text style={{ color: colors.warning, lineHeight: 20, fontSize: 13, fontFamily: 'Figtree_600SemiBold' }}>{result.verdict.safetyNote}</Text> : null}
                </View>
              ) : null}
              {result.notes.map((note) => <Text key={note} style={{ color: colors.textMuted, lineHeight: 19, fontSize: 12 }}>{note}</Text>)}
              <Text style={{ color: colors.textMuted, lineHeight: 19, fontSize: 12 }}>The photo was not saved. Answer the check question under “Is this step ready?” to add your own report.</Text>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
