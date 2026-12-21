import React, { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Button } from '@/kit/Button';
import { chefApi } from '@/lib/chefApi';
import { Field, Page } from '@/features/menu/ui';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Pan notes + optional live preview. Does not claim the camera can verify
 * safe internal cooking temperatures.
 */
export default function CameraScreen() {
  const { colors } = useTheme();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [seen, setSeen] = useState('');
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraNote, setCameraNote] = useState('Camera preview is optional. Cuisine uses your typed description unless a vision session is active.');

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  async function startCamera() {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Live camera preview is available in the browser. On this device, describe the pan in text.');
      return;
    }
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' } },
      });
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = stream;
      setCameraOn(true);
      setCameraNote('Live preview on. Cuisine still needs your description. The camera alone cannot confirm doneness or safe internal temperature.');
      requestAnimationFrame(() => {
        const node = videoRef.current;
        if (!node) return;
        node.srcObject = stream;
        void node.play().catch(() => undefined);
      });
    } catch {
      setError('Camera permission was denied or unavailable. You can still describe the pan in text.');
      setCameraOn(false);
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraOn(false);
    setCameraNote('Camera preview is off. Typed pan notes still work.');
  }

  async function ask() {
    if (!seen.trim()) return;
    setBusy(true);
    setError('');
    try {
      const result = await chefApi.assistant([
        { role: 'user', content: 'Cooking context: I am describing what is in the pan and need the next practical step. Do not claim you saw the food unless a camera observation is attached.' },
        { role: 'user', content: seen.trim() },
      ]);
      setReply(result.reply);
    } catch {
      setError('Cuisine could not answer just now. Your note is still above. Try again or open the recipe steps.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Page title="Cooking check" subtitle="Describe what you see and Chloe can help with the next step.">
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>{cameraNote}</Text>
      {Platform.OS === 'web' ? (
        <View style={{ gap: 10 }}>
          <View style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 24, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surfaceSoft }}>
            <video
              ref={videoRef}
              muted
              playsInline
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: cameraOn ? 'block' : 'none' }}
            />
            {!cameraOn ? (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 }}>
                <Text style={{ color: colors.textMuted, textAlign: 'center', fontFamily: 'Figtree_500Medium' }}>Camera preview is off</Text>
              </View>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {!cameraOn ? <Button label="Start camera preview" variant="secondary" onPress={startCamera} /> : null}
            {cameraOn ? <Button label="Stop camera" variant="secondary" onPress={stopCamera} /> : null}
          </View>
        </View>
      ) : (
        <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', fontSize: 14, lineHeight: 20 }}>
          Native camera guidance ships with Cook Together when the session grants the camera. Here, type what you see.
        </Text>
      )}
      <Field label="What is in the pan?" value={seen} onChangeText={setSeen} placeholder="Browned onions and a red sauce" />
      <Button label="Ask Chloe" loading={busy} onPress={ask} />
      {error ? <Text style={{ color: colors.error }}>{error}</Text> : null}
      {reply ? <Text accessibilityLiveRegion="polite" style={{ padding: 16, borderRadius: 18, backgroundColor: colors.surfaceSoft, color: colors.text, fontFamily: 'Figtree_400Regular', fontSize: 16, lineHeight: 22 }}>{reply}</Text> : null}
    </Page>
  );
}
