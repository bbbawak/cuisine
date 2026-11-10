import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const KEY = 'cuisine.timerSound';
let context: AudioContext | null = null;

export async function timerSoundEnabled() {
  const saved = await AsyncStorage.getItem(KEY).catch(() => null);
  return saved !== 'off';
}

export async function setTimerSoundEnabled(on: boolean) {
  await AsyncStorage.setItem(KEY, on ? 'on' : 'off');
}

export function previewTimerSound(): 'played' | 'blocked' | 'unsupported' {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'unsupported';
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return 'unsupported';
  try {
    context = context || new Ctx();
    if (context.state === 'suspended') {
      void context.resume();
      return 'blocked';
    }
    const tone = context.createOscillator();
    const gain = context.createGain();
    tone.frequency.value = 880;
    gain.gain.setValueAtTime(0.04, context.currentTime);
    tone.connect(gain);
    gain.connect(context.destination);
    tone.start();
    tone.stop(context.currentTime + 0.35);
    return 'played';
  } catch {
    return 'blocked';
  }
}

export function notifyTimerFinished(title: string, body: string): 'shown' | 'denied' | 'unsupported' | 'needs-permission' {
  if (Platform.OS !== 'web' || typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  if (Notification.permission !== 'granted') return 'needs-permission';
  try {
    new Notification(title, { body });
    return 'shown';
  } catch {
    return 'unsupported';
  }
}

export async function askTimerNotifications(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (Platform.OS !== 'web' || typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  const result = await Notification.requestPermission();
  return result === 'granted' ? 'granted' : 'denied';
}
