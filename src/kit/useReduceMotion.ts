import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

export function useReduceMotion() {
  const [reduce, setReduce] = useState(() => Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false);
  useEffect(() => {
    let stop: () => void = () => undefined;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const media = window.matchMedia('(prefers-reduced-motion: reduce)');
      const apply = () => setReduce(media.matches);
      apply();
      media.addEventListener?.('change', apply);
      stop = () => media.removeEventListener?.('change', apply);
    } else {
      AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => undefined);
      const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
      stop = () => sub.remove();
    }
    return stop;
  }, []);
  return reduce;
}

