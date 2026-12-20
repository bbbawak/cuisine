// Deadlines survive route changes, suspended tabs and refresh; display ticks never mutate duration.
export function timerSeconds(timer, now = Date.now()) {
  if (!timer) return null;
  return Math.max(0, Math.ceil(timer.endsAt == null ? timer.remaining : (timer.endsAt - now) / 1000));
}
export function pauseTimer(timer, now = Date.now()) {
  return timer ? { ...timer, remaining: timerSeconds(timer, now), endsAt: null } : null;
}
export function resumeTimer(timer, now = Date.now()) {
  return timer ? { ...timer, endsAt: now + timer.remaining * 1000 } : null;
}
export function extendTimer(timer, seconds, now = Date.now()) {
  if (!timer) return null;
  const remaining = timerSeconds(timer, now) + seconds;
  return { ...timer, remaining, alerted: false, endsAt: timer.endsAt == null ? null : now + remaining * 1000 };
}
export function resetTimer(timer) {
  if (!timer) return null;
  const remaining = Number(timer.duration) || timerSeconds(timer) || timer.remaining;
  return { ...timer, remaining, endsAt: null, alerted: false };
}

// Retrying a cue or a named timer preserves its current deadline and paused state.
export function startCookTimer(timers, next, now = Date.now()) {
  const name = (next.purpose || '').trim().toLowerCase();
  const matches = item => item.id === next.id || (item.manual && next.manual && name
    && item.recipeId === next.recipeId && item.step === next.step && item.duration === next.duration
    && (item.purpose || '').trim().toLowerCase() === name);
  if (timers.some(item => matches(item) && timerSeconds(item, now) > 0)) return timers;
  return [...timers.filter(item => !matches(item)), next]
    .sort((a, b) => a.step - b.step || (a.cue ?? 0) - (b.cue ?? 0));
}
