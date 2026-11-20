import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

/** Real getUserMedia preview for Cook Together host. No doneness claims. */
export function LiveCameraPreview() {
  const { colors } = useTheme();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [on, setOn] = useState(false);
  const [note, setNote] = useState('Camera stays off until you opt in.');

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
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
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;
      setOn(true);
      setNote('Preview on. Guests see this only after you go live. Camera cannot confirm safe internal temperature.');
      requestAnimationFrame(() => {
        const node = videoRef.current;
        if (!node) return;
        node.srcObject = stream;
        void node.play().catch(() => undefined);
      });
    } catch {
      setOn(false);
      setNote('Camera permission denied. You can still host without a preview.');
    }
  }

  function stop() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setOn(false);
    setNote('Camera off.');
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
          <Pressable accessibilityRole="button" accessibilityLabel="Stop camera" onPress={stop} style={{ alignSelf: 'flex-start', minHeight: 40, paddingHorizontal: 12, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff', fontFamily: 'Figtree_700Bold' }}>Stop camera</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
