import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/** Real getUserMedia preview for Cook Together host. No doneness claims. */
export function LiveCameraPreview({ onFrame, checking = false }: { onFrame?: (image: string) => void; checking?: boolean } = {}) {
  const { colors } = useTheme();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mounted = useRef(true);
  const [on, setOn] = useState(false);
  const [note, setNote] = useState('Camera stays off until you opt in.');

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    };
  }, []);

  async function start() {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setNote('Live preview needs the browser camera. On native, join the live room after go-live for the stream.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });
      if (!mounted.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;
      setOn(true);
      setNote(onFrame ? 'Camera on. Chloe sees a frame when you choose Check now.' : 'Preview on. Guests see this only after you go live. Camera cannot confirm safe internal temperature.');
      requestAnimationFrame(() => {
        const node = videoRef.current;
        if (!node || streamRef.current !== stream) return;
        node.srcObject = stream;
        void node.play().catch(() => undefined);
      });
    } catch {
      setOn(false);
      setNote(onFrame ? 'Camera unavailable. You can still upload a photo.' : 'Camera permission denied. You can still host without a preview.');
    }
  }

  function stop() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setOn(false);
    setNote('Camera off.');
  }

  function checkFrame() {
    const video = videoRef.current;
    if (!onFrame || !video?.videoWidth || !video.videoHeight) {
      setNote('Wait a moment for the camera image.');
      return;
    }
    const frame = document.createElement('canvas');
    const scale = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight));
    frame.width = Math.round(video.videoWidth * scale);
    frame.height = Math.round(video.videoHeight * scale);
    const context = frame.getContext('2d');
    if (!context) return;
    context.drawImage(video, 0, 0, frame.width, frame.height);
    onFrame(frame.toDataURL('image/jpeg', 0.8));
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceSoft }}>
      {Platform.OS === 'web' ? (
        <video
          ref={videoRef}
          muted
          playsInline
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: on ? 'block' : 'none' }}
        />
      ) : null}
      {!on ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 10 }}>
          <Text style={{ color: colors.text, fontFamily: 'Figtree_700Bold', fontSize: 16 }}>Camera off</Text>
          <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 13, textAlign: 'center', lineHeight: 18 }}>{note}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Start camera preview" onPress={start} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 14, backgroundColor: colors.accentFill, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold' }}>Start camera preview</Text>
          </Pressable>
        </View>
      ) : (
        <View style={{ position: 'absolute', left: 12, right: 12, bottom: 12, gap: 8 }}>
          <Text style={{ color: '#fff', fontFamily: 'Figtree_500Medium', fontSize: 12, textShadowColor: '#000', textShadowRadius: 4 }}>{note}</Text>
          {onFrame ? <Pressable accessibilityRole="button" disabled={checking} onPress={checkFrame} style={{ alignSelf: 'flex-start', backgroundColor: colors.accentFill, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, justifyContent: 'center' }}>
            <Text style={{ color: colors.onAccent, fontFamily: 'Figtree_700Bold' }}>{checking ? 'Checking…' : 'Check now'}</Text>
          </Pressable> : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Stop camera" onPress={stop} style={{ alignSelf: 'flex-start', minHeight: 40, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontFamily: 'Figtree_700Bold' }}>Stop camera</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
