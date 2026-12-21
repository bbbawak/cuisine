import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { getSessionToken } from '@/lib/session';
import { getApiUrl } from '@/utils/api';
import { useTheme } from '@/theme/ThemeProvider';
import { createStagingClipClient, type StagingClipCapability, type StagingClipJob } from '../../../shared/staging-clip-client';

function RehearsalPanel() {
  const { colors } = useTheme();
  const client = React.useMemo(() => createStagingClipClient({
    appOrigin: getApiUrl(),
    getToken: getSessionToken,
  }), []);
  const [cap, setCap] = React.useState<StagingClipCapability | null>(null);
  const [file, setFile] = React.useState<File | null>(null);
  const [job, setJob] = React.useState<StagingClipJob | null>(null);
  const [media, setMedia] = React.useState<Blob | null>(null);
  const [playback, setPlayback] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState('');
  const operation = React.useRef<AbortController | null>(null);
  React.useEffect(() => {
    const reading = new AbortController();
    void client.capability(reading.signal).then((result) => {
      if (!reading.signal.aborted) setCap(result);
    });
    return () => {
      reading.abort();
      operation.current?.abort();
      operation.current = null;
    };
  }, [client]);
  React.useEffect(() => {
    if (!media) { setPlayback(''); return; }
    const url = URL.createObjectURL(media);
    setPlayback(url);
    return () => URL.revokeObjectURL(url);
  }, [media]);

  if (!cap) return null;

  async function updatePreview(next: StagingClipJob, signal: AbortSignal) {
    if (signal.aborted) return;
    setJob(next);
    if (next.status === 'ready' && next.playbackPath) {
      const blob = await client.preview(next, signal);
      if (!signal.aborted) { setMedia(blob); setNote('Private test preview. Not published.'); }
    } else {
      setMedia(null);
      if (next.status === 'failed') setNote('The clip could not be processed. It was not published.');
      else if (next.status === 'ready') setNote('The private preview could not be verified.');
      else if (next.status === 'queued' || next.status === 'processing') setNote('Still waiting for the staging worker. Nothing was published.');
      else if (next.status === 'pending') setNote('The upload did not finish. Archive this test ticket to start over.');
    }
  }
  async function task(action: (signal: AbortSignal) => Promise<void>) {
    if (operation.current) return;
    const current = new AbortController();
    operation.current = current;
    setBusy(true);
    setNote('');
    try { await action(current.signal); }
    catch (error) {
      if (operation.current === current) {
        setNote(current.signal.aborted || (error instanceof Error && error.name === 'AbortError')
          ? 'Stopped waiting on this page. The staging worker may still finish.'
          : 'The private test did not finish. Check its status or try again.');
      }
    } finally {
      if (operation.current === current) {
        operation.current = null;
        setBusy(false);
      }
    }
  }
  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', opacity: disabled ? 0.55 : 1 }}>
      <Text style={{ color: colors.accent, fontFamily: 'Figtree_700Bold' }}>{label}</Text>
    </Pressable>
  );
  const existing = job && !['archived', 'expired', 'canceled'].includes(job.status);
  return (
    <View style={{ borderTopWidth: 1, borderColor: colors.line, paddingTop: 12, marginTop: 12, gap: 6 }}>
      <Text accessibilityRole="header" style={{ color: colors.text, fontFamily: 'Figtree_700Bold' }}>Private staging reel test</Text>
      <Text style={{ color: colors.textMuted }}>Only your staging account can view this test clip. It will not be published.</Text>
      {!existing ? <>
        {React.createElement('input', {
          type: 'file',
          accept: cap.contentTypes.join(','),
          'aria-label': 'Select a private staging clip',
          disabled: busy,
          onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
            setFile(event.target.files?.[0] || null);
            setMedia(null);
            setNote('');
          },
        })}
        {button('Run private clip test', () => {
          if (!file) return;
          void task(async (signal) => {
            setMedia(null);
            const sent = await client.upload(file, cap, signal, (id) => {
              if (!signal.aborted) setJob({ id, status: 'pending' });
            });
            if (signal.aborted) return;
            setFile(null);
            setJob(sent);
            const latest = ['queued','processing'].includes(sent.status)
              ? await client.poll(sent.id, signal, (next) => { if (!signal.aborted) setJob(next); })
              : sent;
            await updatePreview(latest, signal);
          });
        }, busy || !file)}
      </> : <>
        <Text style={{ color: colors.textMuted }}>Test clip: {job.status} · not published</Text>
        {button('Check private clip', () => {
          void task(async (signal) => {
            const current = await client.poll(job.id, signal, (next) => { if (!signal.aborted) setJob(next); });
            await updatePreview(current, signal);
          });
        }, busy)}
        {button('Archive private clip', () => {
          void task(async (signal) => {
            const archived = await client.archive(job.id, signal);
            if (signal.aborted) return;
            setMedia(null);
            setFile(null);
            setJob(archived);
            setNote('Test clip archived. It was not published.');
          });
        }, busy || job.status === 'processing')}
      </>}
      {busy ? button('Stop waiting', () => operation.current?.abort()) : null}
      {media && playback && job?.status === 'ready' ? React.createElement('video', {
        src: playback,
        controls: true,
        preload: 'metadata',
        playsInline: true,
        'aria-label': 'Private test reel preview',
        style: { width: '100%', maxHeight: 420 },
      }) : null}
      {note ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textMuted }}>{note}</Text> : null}
    </View>
  );
}

export function StagingVideoRehearsal({ accountKey }: { accountKey: string }) {
  return accountKey ? <RehearsalPanel key={accountKey} /> : null;
}
