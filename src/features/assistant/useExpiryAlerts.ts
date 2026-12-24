import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { kitchen } from '@/lib/kitchen';
import { notifyTimerFinished } from '@/lib/timer-alert';
import { useToast } from '@/kit/Feedback';
import { pantryExpiries, expiryAlertKey } from '../../../shared/pantry-expiry';

export function useExpiryAlerts(accountId: string | undefined, suggestionKey: string) {
  const toast = useToast();
  const latest = useRef(toast);
  latest.current = toast;
  useEffect(() => {
    if (!accountId) return;
    const key = `cuisine.expiry-alerts.v1.${accountId}`;
    let mounted = true;
    let checking = false;
    const check = async () => {
      if (checking || !mounted || AppState.currentState === 'background') return;
      checking = true;
      try {
        const [raw, preference, suggestions] = await Promise.all([
          AsyncStorage.getItem(key),
          AsyncStorage.getItem('cuisine.chefUseKitchen'),
          AsyncStorage.getItem(suggestionKey),
        ]);
        if (suggestions !== 'enabled' || preference === 'off' || !mounted || String(AppState.currentState) === 'background') return;
        const pantry = await kitchen.pantry();
        if (!mounted) return;
        const previous = JSON.parse(raw || '[]');
        const seen = new Set<string>(Array.isArray(previous) ? previous : []);
        const due = pantryExpiries(pantry).filter((item) => item.days >= 0 && !seen.has(expiryAlertKey(item)));
        if (!due.length) return;
        if (await AsyncStorage.getItem(suggestionKey) !== 'enabled' || !mounted) return;
        for (const item of due) seen.add(expiryAlertKey(item));
        await AsyncStorage.setItem(key, JSON.stringify([...seen].slice(-400)));
        if (!mounted) return;
        const names = due.slice(0, 3).map((item) => item.name).join(', ');
        const more = due.length > 3 ? ` and ${due.length - 3} more` : '';
        const message = `Check the saved dates for ${names}${more} in My Kitchen.`;
        latest.current.success(message);
        notifyTimerFinished('Pantry dates coming up', message);
      } catch { /* Pantry remains available if alerts cannot be loaded. */ }
      finally { checking = false; }
    };
    void check();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') void check(); });
    const interval = setInterval(() => void check(), 60000);
    return () => { mounted = false; clearInterval(interval); subscription.remove(); };
  }, [accountId, suggestionKey]);
}
