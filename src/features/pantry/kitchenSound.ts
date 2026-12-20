import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { playClick, playSoft } from '@/kit/click';

const SOUND_KEY = 'chefbuddy.kitchenSound';
let enabled = false;

export function kitchenSoundOn() {
  return enabled;
}

export function setKitchenSoundEnabled(value: boolean) {
  enabled = value;
}

export function playKitchenClick() {
  if (!enabled) return;
  playClick();
}

export function playKitchenChime() {
  if (!enabled) return;
  playSoft('confirm');
}

export function useKitchenSound() {
  const [sound, setSound] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(SOUND_KEY).then((value) => {
      const on = value === 'on';
      enabled = on;
      setSound(on);
    }).catch(() => undefined);
  }, []);
  function toggle() {
    const next = !sound;
    enabled = next;
    setSound(next);
    void AsyncStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
  }
  return { sound, toggle };
}
