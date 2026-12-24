import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { useToast } from '@/kit/Feedback';
import { notifyTimerFinished, previewTimerSound, timerSoundEnabled } from '@/lib/timer-alert';
import { applyDinnerAction, dinnerSnapshot, type DinnerPlan } from '../../../shared/dinner-plan';

export function useDinnerPlan(accountId?: string) {
  const key = accountId ? `cuisine.dinner.v1.${accountId}` : 'cuisine.dinner.v1';
  const current = useRef<DinnerPlan | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const mounted = useRef(false);
  const [plan, setPlan] = useState<DinnerPlan | null>(null);
  const [now, setNow] = useState(Date.now);
  const toast = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;

  useEffect(() => {
    mounted.current = true;
    queue.current = queue.current.then(async () => {
      const raw = await AsyncStorage.getItem(key);
      const saved = raw ? JSON.parse(raw) : null;
      if (!mounted.current || !saved || !Array.isArray(saved.dishes) || !Array.isArray(saved.timers)) return;
      current.current = saved;
      setPlan(saved);
      setNow(Date.now());
    }).catch(() => undefined);
    return () => { mounted.current = false; };
  }, [key]);

  const run = (name: string, args: Record<string, unknown>) => {
    const operation = queue.current.then(async () => {
      const at = Date.now();
      const next = applyDinnerAction(current.current, name, args, at);
      if (next.plan && next.plan !== current.current) {
        const payload=JSON.stringify(next.plan);
        await AsyncStorage.setItem(key,payload);
        if(await AsyncStorage.getItem(key)!==payload) throw new Error('The dinner plan save could not be confirmed.');
        current.current = next.plan;
        if (mounted.current) setPlan(next.plan);
      }
      if (mounted.current) setNow(at);
      return next.result;
    });
    queue.current = operation.then(() => undefined, () => undefined);
    return operation.catch(() => ({ ok: false as const, error: 'The dinner plan could not be saved.' }));
  };

  useEffect(() => {
    if (!plan) return;
    let checking = false;
    const tick = () => {
      const at = Date.now();
      setNow(at);
      if (checking || !current.current?.timers.some((timer) => !timer.alerted && timer.endsAt <= at)) return;
      checking = true;
      queue.current = queue.current.then(async () => {
        const saved = current.current;
        if (!saved || !mounted.current) return;
        const finished = saved.timers.filter((timer) => !timer.alerted && timer.endsAt <= at);
        if (!finished.length) return;
        const next = { ...saved, timers: saved.timers.map((timer) => finished.includes(timer) ? { ...timer, alerted: true } : timer) };
        const payload=JSON.stringify(next);
        await AsyncStorage.setItem(key,payload);
        if(await AsyncStorage.getItem(key)!==payload)throw new Error('The timer completion could not be confirmed.');
        current.current = next;
        if (!mounted.current) return;
        setPlan(next);
        const message = finished.map((timer) => timer.label).join(', ');
        toastRef.current.success(`Dinner timer finished for ${message}.`);
        notifyTimerFinished('Dinner timer finished', message);
        if (await timerSoundEnabled()) previewTimerSound();
      }).catch(() => undefined).finally(() => { checking = false; });
    };
    tick();
    const clock = setInterval(tick, 1000);
    return () => clearInterval(clock);
  }, [key, plan]);

  return { run, getPlan: () => current.current, snapshot: dinnerSnapshot(plan, now) };
}
