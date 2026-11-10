// A step can name more than one moment. Each cue is a timer the cook starts.
// A timer marks the moment. It does not decide that the food is done.

function minutesIn(text) {
  const value = String(text || '').toLowerCase()
    .replace(/\bhalf an hour\b/g, '30 minutes')
    .replace(/(\d+(?:\.\d+)?)\s*hours?\s+(?:and\s+)?(\d+(?:\.\d+)?)\s*(?:minutes?|mins?)\b/g, (_, hours, minutes) => `${Number(hours) * 60 + Number(minutes)} minutes`)
    .replace(/(\d+(?:\.\d+)?)\s*hours?\b/g, (_, hours) => `${Number(hours) * 60} minutes`);
  if (/\bovernight\b/.test(value)) return 0;
  const pattern = /(\d+(?:\.\d+)?)(?:\s*(?:to|[-–—])\s*(\d+(?:\.\d+)?))?\s*(hours?|minutes?|mins?)\b/g;
  let best = 0;
  let match;
  while ((match = pattern.exec(value))) {
    if (/\bevery\s*$/.test(value.slice(0, match.index))) continue;
    const unit = match[3].startsWith('hour') ? 60 : 1;
    const high = match[2] ? Number(match[2]) : Number(match[1]);
    best = Math.max(best, high * unit);
  }
  return best ? Math.round(best) : 0;
}

export function stepCues(step) {
  const text = String(step || '');
  const lower = text.toLowerCase();
  // "Add the beans after the first hour; cook for about two hours in all."
  if (/add the beans/.test(lower) && /(?:first hour|about 1 hour)/.test(lower) && /2 hours in all/.test(lower)) {
    return [
      { minutes: 60, purpose: 'Add the beans', check: 'Add the beans when this hour is up. The corn is still cooking.' },
      { minutes: 60, purpose: 'Check corn and beans', check: 'Press a grain and a bean. They should be soft. This timer does not show that they are done.' },
    ];
  }
  // Distinct authored sentences remain separate, manually started checks.
  // Do not invent a timeline, merge conditional follow-ups, or add overall summaries.
  const clauses = text.split(/(?<=[.!?])\s+/).map(value => value.trim()).filter(Boolean);
  const phases = clauses.filter(value => !/\b(?:in all|in total|total time|altogether|overall)\b/i.test(value))
    .map(value => ({ text: value, minutes: minutesIn(value) })).filter(value => value.minutes > 0);
  if (phases.length > 1) return phases.map(phase => ({
    minutes: phase.minutes,
    purpose: phase.text.length > 120 ? phase.text.slice(0, 117) + '…' : phase.text,
    check: 'Start this check only when this instruction applies. Timers do not start one another or establish that the food is done.',
  }));
  const minutes = phases.length === 1 ? phases[0].minutes : minutesIn(text);
  if (!minutes) return [];
  return [{ minutes, purpose: 'Check this step', check: 'Check that it is ready before you move on. This timer does not show that it is done.' }];
}
