import React, { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/kit/Button';
import { useTheme } from '@/theme/ThemeProvider';

export function DeviceCheck() {
  const { colors } = useTheme();
  const [note, setNote] = useState('Check the camera and microphone before you go live. Nothing is broadcast yet.');
  async function check() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
      stream.getTracks().forEach((track) => track.stop());
      setNote('Camera and microphone are ready. They stay off until you start the session and turn the camera on.');
    } catch {
      setNote('Camera permission was denied. You can still host the recipe and the comments.');
    }
  }
  return (
    <>
      <Button label="Check camera and microphone" variant="secondary" onPress={check} />
      <Text style={{ color: colors.textMuted, fontFamily: 'Figtree_400Regular', lineHeight: 20 }}>{note}</Text>
    </>
  );
}
