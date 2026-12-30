import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

type Sentinel = { release: () => Promise<void>; addEventListener: (type: 'release', fn: () => void) => void };
export type WakeLockState = 'off' | 'on' | 'unsupported' | 'blocked';
let nativeLocks = 0;

// Keeps the screen awake while cooking or talking to Chloe. In the phone apps the system does it; on the web, where the browser allows it. Browsers drop the lock when the tab is hidden, so it is asked for again when the tab returns.
export function useWakeLock(wanted: boolean): WakeLockState {
  const [state, setState] = useState<WakeLockState>('off');
  useEffect(() => {
    if (!wanted) { setState('off'); return undefined; }
    if (Platform.OS !== 'web') {
      const tag = `cuisine-${nativeLocks += 1}`;
      let live = true;
      activateKeepAwakeAsync(tag).then(
        () => { if (live) setState('on'); else void Promise.resolve(deactivateKeepAwake(tag)).catch(() => undefined); },
        () => { if (live) setState('blocked'); },
      );
      return () => { live = false; void Promise.resolve(deactivateKeepAwake(tag)).catch(() => undefined); };
    }
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) { setState('unsupported'); return undefined; }
    let sentinel: Sentinel | null = null;
    let live = true;
    const request = async () => {
      try {
        const next = (await (navigator as unknown as { wakeLock: { request: (type: 'screen') => Promise<Sentinel> } }).wakeLock.request('screen'));
        if (!live) { void next.release(); return; }
        sentinel = next;
        setState('on');
        next.addEventListener('release', () => { if (sentinel === next) sentinel = null; if (live) setState('off'); });
      } catch { if (live) setState('blocked'); }
    };
    void request();
    const onVisible = () => { if (document.visibilityState === 'visible' && !sentinel) void request(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { live = false; document.removeEventListener('visibilitychange', onVisible); void sentinel?.release().catch(() => undefined); };
  }, [wanted]);
  return state;
}
