import React, { useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { LiveVoiceCoach } from '@/features/voice/LiveVoiceCoach';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { kitchen } from '@/lib/kitchen';
import { Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

type Line = { role: 'user' | 'assistant'; content: string };
type Heard = {
  lang: string;
  start: () => void;
  onresult: ((event: { results: { 0?: { 0?: { transcript?: string } } } }) => void) | null;
  onerror: (() => void) | null;
};

export function AssistantChat({ title, subtitle }: { title: string; subtitle: string }) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hearing, setHearing] = useState(false);


  async function send(spoken?: string) {
    const content = (spoken ?? text).trim();
    if (!content) return;
    const notes = await kitchen.notes();
    const history: Line[] = [...lines, { role: 'user', content }];
    setLines(history);
    if (!spoken) setText('');
    setBusy(true);
    setError('');
    try {
      const messages = [
        { role: 'system', content: notes ? `The cook's notes: ${notes}` : 'You are Chef Nala, a warm cooking assistant. Answer in short practical steps.' },
        ...history,
      ];
      const result = await chefApi.assistant(messages);
      setLines([...history, { role: 'assistant', content: result.reply }]);
    } catch {
      setError('Failed to get assistant reply.');
    } finally {
      setBusy(false);
    }
  }

  function speak() {
    if (Platform.OS !== 'web') {
      setError('Voice typing is available in the browser.');
      return;
    }
    const recognition = window as unknown as { SpeechRecognition?: new () => Heard; webkitSpeechRecognition?: new () => Heard };
    const Ctor = recognition.SpeechRecognition || recognition.webkitSpeechRecognition;
    if (!Ctor) {
      setError('This browser cannot hear you. Type the question instead.');
      return;
    }
    const heard = new Ctor();
    heard.lang = 'en-US';
    heard.onresult = (event) => {
      const said = event.results[0]?.[0]?.transcript || '';
      setHearing(false);
      if (said) send(said);
    };
    heard.onerror = () => {
      setHearing(false);
      setError('The microphone did not catch that. Type the question instead.');
    };
    setHearing(true);
    setError('');
    heard.start();
  }

  return (
    <Page title={title} subtitle={subtitle}>
      <View style={{ gap: 10 }}>
        {lines.map((line, index) => (
          <View key={`${line.role}-${index}`} style={{ alignSelf: line.role === 'user' ? 'flex-end' : 'flex-start', maxWidth: '90%', backgroundColor: line.role === 'user' ? colors.accentFill : colors.surface, borderRadius: 16, padding: 12 }}>
            <Text style={{ color: line.role === 'user' ? colors.onAccent : colors.text, fontFamily: 'Figtree_400Regular', fontSize: 15, lineHeight: 21 }}>{line.content}</Text>
          </View>
        ))}
      </View>
      <Field label="Message" value={text} onChangeText={setText} placeholder="What can I make with rice?" suggest="any" fill="word" />
      <Button label="Send" loading={busy} onPress={() => send()} />
      <Button label={hearing ? 'Listening…' : 'Speak'} variant="secondary" disabled={hearing || busy} onPress={speak} />
      <LiveVoiceCoach/>
      {error ? <Text style={{ color: colors.error, fontFamily: 'Figtree_500Medium', lineHeight: 20 }}>{error}</Text> : null}
    </Page>
  );
}

export default function AssistantScreen() {
  return <AssistantChat title="Cooking assistant" subtitle="Ask what to cook, how to fix a sauce, or what to swap." />;
}
