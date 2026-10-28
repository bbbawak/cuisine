import React, { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

type MediaTrack = { kind: string; attach: () => HTMLMediaElement };
type RoomPerson = { identity?: string; name?: string };

export function WebStage({ token, url, publish }: { token: string; url: string; publish: boolean }) {
  const { colors } = useTheme();
  const stageId = React.useId().replace(/:/g, '');
  const [note, setNote] = useState('Connecting to the studio.');
  const [mounted, setMounted] = useState(false);
  const hear = useRef<(() => void) | null>(null);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    let room: { disconnect: () => void } | null = null;
    let cancelled = false;
    if (!mounted || !token || !url) return undefined;
    const root = document.getElementById(stageId);
    if (!root) return undefined;
    root.replaceChildren();
    const startMedia = (el: HTMLMediaElement) => {
      const played = el.play();
      if (played && typeof played.catch === 'function') {
        played.catch(() => setNote('Tap the stage to hear the kitchen. The picture can stay on without sound.'));
      }
    };
    const place = (track: MediaTrack, label: string) => {
      const el = track.attach();
      el.autoplay = true;
      const mine = label === 'You';
      if (track.kind === 'audio') {
        el.muted = mine;
        root.append(el);
        if (!mine) startMedia(el);
        return;
      }
      if (track.kind !== 'video') return;
      el.playsInline = true;
      el.muted = true;
      el.style.width = '100%';
      el.style.height = '220px';
      el.style.objectFit = 'cover';
      el.style.borderRadius = '16px';
      el.style.background = '#14110F';
      const wrap = document.createElement('div');
      wrap.style.flex = '1';
      wrap.style.minWidth = '200px';
      const caption = document.createElement('div');
      caption.textContent = label;
      caption.style.color = '#F6F1EA';
      caption.style.font = '600 13px Figtree, sans-serif';
      caption.style.padding = '6px 2px';
      wrap.append(el, caption);
      root.append(wrap);
      startMedia(el);
    };
    hear.current = () => {
      root.querySelectorAll('audio').forEach((el) => {
        const audio = el as HTMLAudioElement;
        if (!audio.muted) audio.play().catch(() => undefined);
      });
    };
    const labelFor = (person: RoomPerson, fallback: string) => person.name || person.identity || fallback;
    (async () => {
      try {
        const livekit = await import('livekit-client');
        const next = new livekit.Room({ adaptiveStream: true, dynacast: true });
        room = next;
        const onTrack = (track: MediaTrack, _publication: unknown, participant: RoomPerson) => {
          place(track, labelFor(participant, 'Guest'));
        };
        next.on(livekit.RoomEvent.TrackSubscribed, onTrack);
        await next.connect(url, token);
        if (cancelled) {
          next.disconnect();
          return;
        }
        next.remoteParticipants.forEach((person: RoomPerson & { trackPublications?: Map<string, { track?: MediaTrack; isSubscribed?: boolean; setSubscribed?: (on: boolean) => void }> }) => {
          person.trackPublications?.forEach((publication) => {
            if (publication.track) onTrack(publication.track, publication, person);
            else publication.setSubscribed?.(true);
          });
        });
        if (publish) {
          await next.localParticipant.setMicrophoneEnabled(true);
          await next.localParticipant.setCameraEnabled(true);
          const publication = next.localParticipant.getTrackPublication(livekit.Track.Source.Camera);
          if (publication?.track) place(publication.track as MediaTrack, 'You');
          const mic = next.localParticipant.getTrackPublication(livekit.Track.Source.Microphone);
          if (mic?.track) place(mic.track as MediaTrack, 'You');
          setNote('Your camera and microphone are on. Leave the stage to turn them off.');
        } else {
          setNote('You are watching. Your camera and microphone stay off.');
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        const lower = message.toLowerCase();
        setNote(lower.includes('permission') || lower.includes('notallowed')
          ? 'Camera permission was denied. You can keep watching and commenting.'
          : 'Live video did not connect. Comments and the recipe still work.');
      }
    })();
    return () => {
      cancelled = true;
      hear.current = null;
      room?.disconnect();
    };
  }, [mounted, token, url, publish, stageId]);

  return (
    <View style={{ gap: 8 }}>
      <View nativeID={stageId} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, minHeight: 220, backgroundColor: '#14110F', borderRadius: 16, padding: 8 }} />
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>{note}</Text>
      <Text
        accessibilityRole="button"
        onPress={() => {
          hear.current?.();
          const video = document.getElementById(stageId)?.querySelector('video');
          const pip = video as (HTMLVideoElement & { requestPictureInPicture?: () => Promise<unknown> }) | null;
          if (pip?.requestPictureInPicture) pip.requestPictureInPicture().catch(() => setNote('This browser cannot keep the video floating.'));
          else setNote('This browser cannot keep the video floating. The recipe stays beside the stage on a wide screen.');
        }}
        style={{ color: colors.accent, fontFamily: 'Figtree_600SemiBold' }}
      >
        Keep the video up while you cook
      </Text>
    </View>
  );
}
