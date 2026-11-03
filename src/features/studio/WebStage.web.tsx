import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { StageProps } from './stageTypes';
import { useTheme } from '@/theme/ThemeProvider';

type MediaTrack = { kind: string; attach: () => HTMLMediaElement; detach: () => HTMLMediaElement[] };
type RoomPerson = { identity?: string; name?: string; sid?: string };

// One tile per person. Adaptive stream pauses the host when the picture sits in a scrolling page, so a joiner only sees a few frames.

export function WebStage({ token, url, mic=false, camera=false, onStateChange }: StageProps) {
  const { colors } = useTheme();
  const stageId = React.useId().replace(/:/g, '');
  const [note, setNote] = useState('Connecting.');const [deviceError,setDeviceError]=useState('');
  const [mounted, setMounted] = useState(false);const [connected,setConnected]=useState(false);const callback=useRef(onStateChange);callback.current=onStateChange;
  const hear = useRef<(() => void) | null>(null);
  const roomRef = useRef<{ localParticipant: { setMicrophoneEnabled: (on: boolean) => Promise<unknown>; setCameraEnabled: (on: boolean) => Promise<unknown>;isCameraEnabled:boolean;isMicrophoneEnabled:boolean }; disconnect: () => void } | null>(null);
  const micRef = useRef(mic);
  const cameraRef = useRef(camera);
  micRef.current = mic;
  cameraRef.current = camera;

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => {
    let cancelled = false;
    if (!mounted || !token || !url) return undefined;
    const root = document.getElementById(stageId);
    if (!root) return undefined;
    root.replaceChildren();
    setConnected(false);setNote('Connecting to the live kitchen…');callback.current?.({status:'connecting',mic:false,camera:false});
    const tiles = new Map<string, HTMLElement>();
    const startMedia = (el: HTMLMediaElement) => {
      const played = el.play();
      if (played && typeof played.catch === 'function') {
        played.catch(() => setNote('Tap the stage to hear the kitchen. The picture can stay on without sound.'));
      }
    };
    const keyFor = (person: RoomPerson, kind: string) => `${person.identity || person.sid || 'guest'}-${kind}`;
    const place = (track: MediaTrack, person: RoomPerson, fallback: string) => {
      const key = keyFor(person, track.kind);
      tiles.get(key)?.remove();
      const el = track.attach();
      el.autoplay = true;
      const mine = fallback === 'You';
      if (track.kind === 'audio') {
        el.muted = mine;
        tiles.set(key, el);
        root.append(el);
        if (!mine) startMedia(el);
        return;
      }
      if (track.kind !== 'video') return;
      const video = el as HTMLVideoElement;
      video.playsInline = true;
      video.muted = true;
      video.style.width = '100%';
      video.style.height = '100%';
      video.style.objectFit = 'cover';
      video.style.display = 'block';
      video.style.background = '#14110F';
      const wrap = document.createElement('div');
      wrap.style.flex = '1';
      wrap.style.minWidth = '200px';
      wrap.style.height = '220px';
      wrap.style.overflow = 'hidden';
      wrap.style.borderRadius = '16px';
      wrap.style.background = '#14110F';
      wrap.style.position = 'relative';
      const caption = document.createElement('div');
      caption.textContent = fallback === 'You' ? 'You' : (person.name || person.identity || fallback);
      caption.style.position = 'absolute';
      caption.style.left = '8px';
      caption.style.bottom = '8px';
      caption.style.color = '#F6F1EA';
      caption.style.font = '600 13px Figtree, sans-serif';
      caption.style.textShadow = '0 1px 2px rgba(0,0,0,0.6)';
      wrap.append(video, caption);
      tiles.set(key, wrap);
      root.append(wrap);
      startMedia(video);
    };
    hear.current = () => {
      root.querySelectorAll('audio').forEach((el) => {
        const audio = el as HTMLAudioElement;
        if (!audio.muted) audio.play().catch(() => undefined);
      });
    };
    (async () => {
      try {
        const livekit = await import('livekit-client');
        const next = new livekit.Room({
          adaptiveStream: false,
          dynacast: false,
          publishDefaults: { simulcast: false },
        });
        roomRef.current = next;
        const report=()=>callback.current?.({status:'connected',mic:next.localParticipant.isMicrophoneEnabled,camera:next.localParticipant.isCameraEnabled});
        next.on(livekit.RoomEvent.Reconnecting,()=>{if(!cancelled){setNote('Reconnecting to the live kitchen…');callback.current?.({status:'reconnecting',mic:false,camera:false});}});
        next.on(livekit.RoomEvent.Reconnected,()=>{if(!cancelled){setNote('');report();}});
        next.on(livekit.RoomEvent.Disconnected,()=>{if(!cancelled){setConnected(false);setNote('Live media disconnected. Tap Reconnect to join again.');callback.current?.({status:'disconnected',mic:false,camera:false});}});
        next.on(livekit.RoomEvent.LocalTrackUnpublished,(publication)=>{if(publication.track){tiles.get(keyFor(next.localParticipant,publication.track.kind))?.remove();tiles.delete(keyFor(next.localParticipant,publication.track.kind));publication.track.detach().forEach(el=>el.remove());}report();});
        next.on(livekit.RoomEvent.ParticipantDisconnected,person=>{for(const [key,element] of tiles)if(key.startsWith(person.identity+'-')){element.remove();tiles.delete(key);}});
        const onTrack = (track: MediaTrack, _publication: unknown, participant: RoomPerson) => {
          const local = participant.identity && participant.identity === next.localParticipant.identity;
          place(track, participant, local ? 'You' : 'Guest');
        };
        next.on(livekit.RoomEvent.TrackSubscribed, onTrack);
        next.on(livekit.RoomEvent.LocalTrackPublished, (publication: { track?: MediaTrack }) => {
          if (publication.track) place(publication.track, next.localParticipant, 'You');report();
        });
        next.on(livekit.RoomEvent.TrackUnsubscribed, (track: MediaTrack, _publication: unknown, participant: RoomPerson) => {
          tiles.get(keyFor(participant, track.kind))?.remove();
          tiles.delete(keyFor(participant, track.kind));
          track.detach().forEach((el) => el.remove());
        });
        await next.connect(url, token);
        if (cancelled) {
          next.disconnect();
          return;
        }
        next.remoteParticipants.forEach((person: RoomPerson & { trackPublications?: Map<string, { track?: MediaTrack; setSubscribed?: (on: boolean) => void }> }) => {
          person.trackPublications?.forEach((publication) => {
            if (publication.track) onTrack(publication.track, publication, person);
            else publication.setSubscribed?.(true);
          });
        });
        setConnected(true);report();setNote('Connected · Camera and microphone are off until you turn them on.');
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        const lower = message.toLowerCase();
        callback.current?.({status:'error',mic:false,camera:false,message:'Live media could not connect.'});
        setNote(lower.includes('permission') || lower.includes('notallowed')
          ? 'Camera permission was denied. You can keep watching and commenting.'
          : 'Live video did not connect. Comments and the recipe still work.');
      }
    })();
    return () => {
      cancelled = true;
      hear.current = null;
      roomRef.current?.disconnect();
      roomRef.current = null;
      root.replaceChildren();
    };
  }, [mounted, token, url, stageId]);

  useEffect(() => {
    const room = roomRef.current;
    if (!room || !mounted || !connected) return undefined;
    let cancelled = false;
    (async () => {
      try {
        if(mic||camera)setDeviceError('');
        await room.localParticipant.setMicrophoneEnabled(mic);
        await room.localParticipant.setCameraEnabled(camera);
        if (cancelled) return;
        setNote(camera||mic?'':'Connected · Camera and microphone are off.');callback.current?.({status:'connected',camera:room.localParticipant.isCameraEnabled,mic:room.localParticipant.isMicrophoneEnabled});
      } catch (error) {
        const message = error instanceof Error ? error.message : '';
        setDeviceError('A requested camera or microphone could not start. Check this site’s device permissions, then try again.');
        callback.current?.({status:'connected',mic:room.localParticipant.isMicrophoneEnabled,camera:room.localParticipant.isCameraEnabled,message:'A requested camera or microphone could not start.'});
        if (message.toLowerCase().includes('permission') || message.toLowerCase().includes('notallowed')) {
          setNote('Camera permission was denied. You can keep watching and commenting.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mic, camera, mounted, connected, token, url]);

  return (
    <View style={{ gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Live kitchen" onPress={() => hear.current?.()}>
        <View nativeID={stageId} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, minHeight: 220, backgroundColor: '#14110F', borderRadius: 16, padding: 8 }} />
      </Pressable>
      {deviceError?<Text accessibilityRole="alert" style={{color:colors.error,lineHeight:20}}>{deviceError}</Text>:null}
      {note ? <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>{note}</Text> : null}
    </View>
  );
}
