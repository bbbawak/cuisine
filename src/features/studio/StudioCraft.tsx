import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Icon, IconName } from '@/kit/Icon';
import { requestJson } from '@/lib/http';
import { getSessionToken } from '@/lib/session';
import { getApiUrl } from '@/utils/api';
import { useTheme } from '@/theme/ThemeProvider';

export type Range = { url: string; start: number; end: number; mutes?: { start: number; end: number }[]; marks?: { at: number; kind: 'moment' | 'plate' }[]; locked?: boolean };
export type Craft = {
  transition: 'none' | 'fade' | 'slide' | 'wipe' | 'zoom';
  labelMotion: 'none' | 'fade' | 'slide' | 'pop';
  captions: { start: number; end: number; text: string }[];
  narration: { url: string; synthetic: boolean } | null;
  music: { url: string; volume: number } | null;
  originalVolume: number;
  narrationScript?:string;
};
export const EMPTY_CRAFT: Craft = { transition: 'fade', labelMotion: 'fade', captions: [], narration: null, music: null, originalVolume: 1 };

// Sound, captions, motion and smart editing for Cuisine Studio. Each tool asks the server to measure or
// create something and shows the result here; the video itself only changes when it is rendered.
export function StudioCraft({ craft, setCraft, uploadClips, applyClips, script, signedIn, panel, onStatus }: {
  craft: Craft; setCraft: React.Dispatch<React.SetStateAction<Craft>>; uploadClips: () => Promise<Range[]>; applyClips: (ranges: Range[]) => void;
  script: string; signedIn: boolean; panel?:string; onStatus: (text: string) => void;
}) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState('');
  const [voiceMode, setVoiceMode] = useState<'original' | 'record' | 'ai'>(craft.narration ? (craft.narration.synthetic ? 'ai' : 'record') : 'original');
  const [aiScript, setAiScript] = useState(craft.narrationScript||script);
  const [scriptApproved,setScriptApproved]=useState(false);
  const [audioPreview,setAudioPreview]=useState('');
  const audioPreviewRef=useRef('');
  useEffect(()=>()=>{if(audioPreviewRef.current)URL.revokeObjectURL(audioPreviewRef.current);if(recorder.current){recorder.current.onstop=null;if(recorder.current.state!=='inactive')recorder.current.stop();recorder.current.stream.getTracks().forEach(track=>track.stop());}},[]);
  const [voice, setVoice] = useState('nova');
  const [consent, setConsent] = useState(false);
  const [recording, setRecording] = useState(false);
  const [smartNote, setSmartNote] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const update = (patch: Partial<Craft>) => setCraft((current) => ({ ...current, ...patch }));
  const needAccount = () => { if (signedIn) return false; onStatus('Sign in to use Studio sound, captions and smart editing.'); return true; };

  async function sendAudio(blob: Blob) {
    const endpoint = `${getApiUrl()}/api/media/audio`;
    const token = await getSessionToken(endpoint);
    const response = await fetch(endpoint, { method: 'POST', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': blob.type || 'audio/webm' }, body: blob });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || 'The sound could not be uploaded.');
    return String(body.url);
  }
  async function task(name: string, work: () => Promise<void>) {
    if (busy || needAccount()) return;
    setBusy(name);
    try { await work(); } catch (error) { onStatus(error instanceof Error ? error.message : 'That did not work. Please try again.'); } finally { setBusy(''); }
  }

  const smart = (mode: 'pauses' | 'highlights' | 'commands') => task(mode, async () => {
    if(mode==='commands'&&!consent){onStatus('Confirm audio transcription in Voice first. Nothing was sent.');return;}
    const clips = await uploadClips();
    const result = await requestJson<{ clips: Range[]; note: string; removedSeconds?: number; seconds?: number }>(`${getApiUrl()}/api/media/${mode==='commands'?'command-cuts':'smart-edit'}`, { method: 'POST', body: JSON.stringify({ mode, clips, target: 30, consent: mode==='commands'&&consent, audio_only: mode==='commands' }) }, 'Smart editing did not work.', 120000);
    applyClips(result.clips);
    setSmartNote(mode==='commands'?result.note:mode === 'pauses' ? `${result.removedSeconds ? `${result.removedSeconds} s of pauses removed. ` : ''}${result.note}` : `${result.clips.length} moments, ${result.seconds} s. ${result.note}`);
  });

  async function toggleRecord() {
    if (needAccount()) return;
    if (Platform.OS !== 'web') { onStatus('Recording a voice-over works in the browser.'); return; }
    if (recording) { recorder.current?.stop(); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunks.current = [];
      const next = new MediaRecorder(stream);
      next.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); };
      next.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        setRecording(false);
        void task('record', async () => { const url = await sendAudio(new Blob(chunks.current, { type: next.mimeType || 'audio/webm' })); update({ narration: { url, synthetic: false }, originalVolume: Math.min(craft.originalVolume, 0.35) }); onStatus('Voice-over saved. The cooking sound is lowered under your voice.'); });
      };
      recorder.current = next;
      next.start();
      setRecording(true);
      onStatus('Recording your voice-over. Tap Stop when you are done.');
    } catch { onStatus('The microphone is not available. Check your browser permission.'); }
  }

  const narrate = () => task('ai', async () => {
    if(!scriptApproved||!aiScript.trim()){onStatus('Review and approve your narration script first. Nothing was sent.');return;}
    const result = await requestJson<{ url: string }>(`${getApiUrl()}/api/media/narration`, { method: 'POST', body: JSON.stringify({ script: aiScript, voice }) }, 'The AI voice could not be created.', 60000);
    update({ narration: { url: result.url, synthetic: true }, originalVolume: Math.min(craft.originalVolume, 0.35) });
    onStatus('AI narration ready. The video will show an "AI voice" label.');
  });

  const transcribe = () => task('captions', async () => {
    if (!consent) { onStatus('Tick the consent box first. Nothing was sent.'); return; }
    const clips = await uploadClips();
    const result = await requestJson<{ captions: Craft['captions']; note: string }>(`${getApiUrl()}/api/media/captions`, { method: 'POST', body: JSON.stringify({ clips, consent: true, transitionSeconds: craft.transition === 'none' || clips.length<2 ? 0 : Math.min(0.5,...clips.map(clip=>(clip.end-clip.start)/3)) }) }, 'Captions could not be made.', 120000);
    update({ captions: result.captions });
    onStatus(result.note);
  });

  const listen = ()=>task('preview',async()=>{
    if(!craft.narration)return;const endpoint=`${getApiUrl()}${craft.narration.url}`;const token=await getSessionToken(endpoint);
    const response=await fetch(endpoint,{headers:token?{Authorization:`Bearer ${token}`}:{}});
    if(!response.ok)throw new Error('This narration preview is unavailable. Your saved video settings are unchanged.');
    const url=URL.createObjectURL(await response.blob());if(audioPreviewRef.current)URL.revokeObjectURL(audioPreviewRef.current);audioPreviewRef.current=url;setAudioPreview(url);
  });

  function pickMusic() {
    if (needAccount()) return;
    if (Platform.OS !== 'web') { onStatus('Adding music works in the browser.'); return; }
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'audio/*'; input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = () => { const file = input.files?.[0]; input.remove(); if (file) void task('music', async () => { if (file.size > 15 * 1024 * 1024) throw new Error('Use a music file under 15 MB.'); const url = await sendAudio(file); update({ music: { url, volume: 0.22 } }); onStatus(`${file.name} is saved on this project. It is not mixed into the video on this host.`); }); };
    input.click();
  }

  return (
    <View style={{ gap: 18 }}>
      <Section visible={!panel||panel==='Clips'||panel==='Sound'||panel==='Voice'} icon="sparkle" title="Smart edit" note="Cuisine measures your own footage: quiet pauses, or the moments with the most movement.">
        <Row>
          <Chip label={busy === 'pauses' ? 'Finding pauses…' : 'Cut pauses'} onPress={() => smart('pauses')} />
          <Chip label="Cuisine pause stays in the clip" onPress={() => setSmartNote('Cuisine pause and continue stay in the clip. Those words are not cut on this host.')} />
          <Chip label={busy === 'highlights' ? 'Choosing…' : 'Pick highlights · 30 s'} onPress={() => smart('highlights')} />
        </Row>
        {smartNote ? <Text style={[styles.note, { color: colors.textMuted }]}>{smartNote}</Text> : null}
      </Section>

      <Section visible={!panel||panel==='Style'} icon="play" title="Motion" note="How clips change and how labels appear.">
        <Row>{(['none', 'fade', 'slide', 'wipe', 'zoom'] as const).map((item) => <Chip key={item} label={item === 'none' ? 'Cut' : cap(item)} on={craft.transition === item} onPress={() => update({ transition: item })} />)}</Row>
        <Row>{(['fade', 'slide', 'pop', 'none'] as const).map((item) => <Chip key={item} label={item === 'none' ? 'Still labels' : `${cap(item)} labels`} on={craft.labelMotion === item} onPress={() => update({ labelMotion: item })} />)}</Row>
      </Section>

      <Section visible={!panel||panel==='Voice'} icon="mic" title="Voice" note="Keep the cooking sound, or record yourself. AI narration is not available on this host.">
        <Row>
          <Chip label="Original sound" on={voiceMode === 'original'} onPress={() => { setVoiceMode('original'); update({ narration: null, originalVolume: 1 }); }} />
          <Chip label="My voice-over" on={voiceMode === 'record'} onPress={() => setVoiceMode('record')} />
          <Chip label="AI narration" on={voiceMode === 'ai'} onPress={() => setVoiceMode('ai')} />
        </Row>
        {voiceMode === 'record' ? <Row>
          <Chip label={recording ? 'Stop recording' : craft.narration && !craft.narration.synthetic ? 'Record again' : 'Record voice-over'} on={recording} onPress={toggleRecord} />
          {craft.narration && !craft.narration.synthetic ? <Text style={[styles.note, { color: colors.success }]}>Voice-over saved</Text> : null}
        </Row> : null}
        {voiceMode === 'ai' ? <Text style={[styles.note, { color: colors.textMuted }]}>AI narration is not available on this host. No synthetic voice is created.</Text> : null}
        {craft.narration?<><Chip label="Listen to narration" onPress={listen}/>{audioPreview&&Platform.OS==='web'?<audio controls src={audioPreview}/>:null}</>:null}
        {craft.narration ? <Row>{([['Cooking sound low', 0.35], ['Cooking sound off', 0]] as const).map(([label, value]) => <Chip key={label} label={label} on={craft.originalVolume === value} onPress={() => update({ originalVolume: value })} />)}</Row> : null}
      </Section>

      <Section visible={!panel||panel==='Voice'} icon="list" title="Captions" note="Captions are made only when transcription is available. Check every line. This host may not be able to transcribe.">
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: consent }} aria-checked={consent} onPress={() => setConsent(!consent)} style={styles.consent}>
          <View style={[styles.box, { borderColor: consent ? colors.accentFill : colors.line, backgroundColor: consent ? colors.accentFill : 'transparent' }]}>{consent ? <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold' }}>✓</Text> : null}</View>
          <Text style={[styles.note, { flex: 1, color: colors.text }]}>Send the sound from my clips to OpenAI to transcribe it</Text>
        </Pressable>
        <Row><Chip label={busy === 'captions' ? 'Listening…' : craft.captions.length ? 'Make captions again' : 'Make captions from speech'} onPress={transcribe} />{craft.captions.length ? <Chip label="Remove captions" onPress={() => update({ captions: [] })} /> : null}</Row>
        {craft.captions.map((line, index) => <View key={`${index}-${line.start}`} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Text style={[styles.time, { color: colors.textMuted }]}>{line.start.toFixed(1)}s</Text>
          <TextInput accessibilityLabel={`Caption ${index + 1}`} value={line.text} onChangeText={(text) => update({ captions: craft.captions.map((item, at) => at === index ? { ...item, text } : item) })} style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.line, backgroundColor: colors.surface }]} />
        </View>)}
      </Section>

      <Section visible={!panel||panel==='Sound'} icon="sound" title="Music" note="Only music you made or have the right to use. A track is saved on the project. This host does not mix it under the video or make it quieter during speech.">
        <Row>
          <Chip label={busy === 'music' ? 'Adding…' : craft.music ? 'Change music' : 'Add music you own'} onPress={pickMusic} />
          {craft.music ? <Chip label="Remove music" onPress={() => update({ music: null })} /> : null}
        </Row>
        {craft.music ? <Row>{([['Quiet', 0.12], ['Medium', 0.22], ['Loud', 0.4]] as const).map(([label, value]) => <Chip key={label} label={label} on={craft.music?.volume === value} onPress={() => update({ music: { ...craft.music!, volume: value } })} />)}</Row> : null}
        <Text style={[styles.note, { color: colors.textMuted }]}>Cuisine does not have a licensed music or sound-effects library yet.</Text>
      </Section>
    </View>
  );
}

const cap = (value: string) => value[0].toUpperCase() + value.slice(1);

function Section({ icon, title, note, children, visible=true }: { icon: IconName; title: string; note: string; children: React.ReactNode; visible?:boolean }) {
  const { colors } = useTheme();
  if(!visible)return null;
  return <View style={[styles.section, { backgroundColor: colors.surface, borderColor: colors.line }]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><View style={[styles.icon, { backgroundColor: colors.accentSoft }]}><Icon name={icon} size={17} color={colors.accent} /></View><Text style={[styles.title, { color: colors.text }]}>{title}</Text></View>
    <Text style={[styles.note, { color: colors.textMuted }]}>{note}</Text>
    {children}
  </View>;
}
function Row({ children }: { children: React.ReactNode }) { return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>{children}</View>; }
function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean(on) }} onPress={onPress} style={({ pressed }) => [styles.chip, { borderColor: on ? colors.accentFill : colors.line, backgroundColor: on ? colors.accentFill : pressed ? colors.surfaceSoft : colors.surface }]}><Text style={[styles.chipText, { color: on ? colors.onAccent : colors.text }]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({
  section: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 10 },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: 'Figtree_700Bold', fontSize: 19 },
  note: { fontFamily: 'Figtree_400Regular', fontSize: 13, lineHeight: 19 },
  chip: { minHeight: 40, borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, justifyContent: 'center' },
  chipText: { fontFamily: 'Figtree_600SemiBold', fontSize: 14 },
  input: { minHeight: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8, fontFamily: 'Figtree_400Regular', fontSize: 14 },
  consent: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  time: { width: 44, fontFamily: 'Figtree_600SemiBold', fontSize: 12 },
});
