import React from 'react';
import Svg, { Circle } from 'react-native-svg';

// A thin progress ring for a cooking timer. progress runs 0 → 1 as the time is used up.
export function TimerRing({ progress, size = 56, color, track }: { progress: number; size?: number; color: string; track: string }) {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const done = Math.min(1, Math.max(0, progress));
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden focusable={false}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
        strokeDasharray={`${length} ${length}`} strokeDashoffset={length * (1 - done)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </Svg>
  );
}
