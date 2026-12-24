import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// Respects prefers-reduced-transparency (web) and reduce-transparency OS settings.
// When true, clear/frosted panels fall back to solid readable surfaces.
export function useReduceTransparency() {
  const [reduce, setReduce] = useState(() => (
    Platform.OS === 'web'
    && typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-transparency: reduce)').matches
  ));
  useEffect(() => {
    let stop: () => void = () => undefined;
    let mounted = true;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const media = window.matchMedia('(prefers-reduced-transparency: reduce)');
      const apply = () => setReduce(media.matches);
      apply();
      if (media.addEventListener) { media.addEventListener('change', apply); stop = () => media.removeEventListener('change', apply); }
      else { media.addListener?.(apply); stop = () => media.removeListener?.(apply); }
    } else {
      const api = AccessibilityInfo as { isReduceTransparencyEnabled?: () => Promise<boolean>; addEventListener?: (event: string, handler: (value: boolean) => void) => { remove: () => void } };
      if (api.isReduceTransparencyEnabled) {
        api.isReduceTransparencyEnabled().then(value => { if (mounted) setReduce(value); }).catch(() => undefined);
        const sub = api.addEventListener?.('reduceTransparencyChanged', setReduce);
        stop = () => sub?.remove();
      }
    }
    return () => { mounted = false; stop(); };
  }, []);
  return reduce;
}
