import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useToast } from '@/kit/Feedback';
import { createLocalVoiceStore } from '../../../shared/chloe-local-preferences.js';

// Explicit user-created reminders only. No background task, notifications permission or external writes.
export function useLocalVoiceReminders(accountId: string | undefined) {
  const toast = useToast();
  const latest = useRef(toast); latest.current = toast;
  useEffect(() => {
    const store = createLocalVoiceStore(AsyncStorage, accountId);
    let live = true, checking = false;
    const visible = () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive' &&
      (Platform.OS !== 'web' || typeof document === 'undefined' || document.visibilityState === 'visible');
    const check = async () => {
      if (!live || checking || !visible()) return;
      checking = true;
      try {
        const due = await store.claimDue(Date.now());
        if (!live || !visible() || !due.length) return;
        latest.current.success('Reminder: ' + due.slice(0, 3).map((row: {task: string}) => row.task).join('; ') + (due.length > 3 ? ` and ${due.length - 3} more.` : '.'));
      } catch { /* No claim if storage failure. */ }
      finally { checking = false; }
    };
    void check();
    const timer = setInterval(() => void check(), 15000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') void check(); });
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.addEventListener('visibilitychange', check);
    return () => { live = false; clearInterval(timer); subscription.remove(); if (Platform.OS === 'web' && typeof document !== 'undefined') document.removeEventListener('visibilitychange', check); };
  }, [accountId]);
}
