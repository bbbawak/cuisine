let context: AudioContext | null = null;

export function playClick() {
  if (typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const AudioContextImpl = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextImpl) return;
  try {
    if (!context) context = new AudioContextImpl();
    if (context.state === 'suspended') context.resume().catch(() => undefined);
    const now = context.currentTime;
    const tone = context.createOscillator();
    const level = context.createGain();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(740, now);
    tone.frequency.exponentialRampToValueAtTime(220, now + 0.028);
    level.gain.setValueAtTime(0.0001, now);
    level.gain.exponentialRampToValueAtTime(0.03, now + 0.006);
    level.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);
    tone.connect(level);
    level.connect(context.destination);
    tone.start(now);
    tone.stop(now + 0.05);
  } catch {
    context = null;
  }
}
