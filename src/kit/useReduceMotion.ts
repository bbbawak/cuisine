import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

export function useReduceMotion() {
  const [reduce, setReduce] = useState(() => Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false);
  useEffect(() => {
    let stop: () => void = () => undefined;
    let mounted = true;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      const apply = () => setReduce(media.matches);
      apply();
      if (media.addEventListener) { media.addEventListener('change', apply); stop = () => media.removeEventListener('change', apply); }
      else { media.addListener?.(apply); stop = () => media.removeListener?.(apply); }
    } else {
      AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduce(value); }).catch(() => undefined);
      const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
      stop = () => sub.remove();
    }
    return () => { mounted = false; stop(); };
  }, []);
  return reduce;
}

