let context: AudioContext | null = null;

function room() {
  if (typeof window === 'undefined') return null;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  const AudioContextImpl = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextImpl) return null;
  try {
    if (!context) context = new AudioContextImpl();
    if (context.state === 'suspended') context.resume().catch(() => undefined);
    return context;
  } catch {
    context = null;
    return null;
  }
}

function blip(ctx: AudioContext, frequency: number, when: number, duration: number, peak: number) {
  const tone = ctx.createOscillator();
  const level = ctx.createGain();
  tone.type = 'sine';
  tone.frequency.setValueAtTime(frequency, when);
  tone.frequency.exponentialRampToValueAtTime(Math.max(120, frequency * 0.84), when + duration);
  level.gain.setValueAtTime(0.0001, when);
  level.gain.exponentialRampToValueAtTime(peak, when + 0.008);
  level.gain.exponentialRampToValueAtTime(0.0001, when + duration);
  tone.connect(level);
  level.connect(ctx.destination);
  tone.start(when);
  tone.stop(when + duration + 0.02);
}

export function playClick() {
  const ctx = room();
  if (!ctx) return;
  blip(ctx, 740, ctx.currentTime, 0.042, 0.03);
}

export function playSoft(kind: 'tick' | 'confirm' = 'tick') {
  const ctx = room();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (kind === 'confirm') {
    blip(ctx, 523, now, 0.09, 0.016);
    blip(ctx, 659, now + 0.06, 0.12, 0.014);
    return;
  }
  blip(ctx, 988, now, 0.04, 0.018);
}
