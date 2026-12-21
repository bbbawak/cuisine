const RECENT_COOK = 6 * 60 * 60 * 1000;
const RECENT_OUTCOME = 36 * 60 * 60 * 1000;

/** @returns {{ kind: 'resume' | 'finished' | 'ended', next: string } | null} */
export function cookReturnIntent(message) {
  const text = String(message || '').trim().replace(/[’]/g, "'").replace(/^(?:hey[, ]+)?chloe[, ]+/i, '');
  const finish = text.match(/^(?:dinner(?:'s| is) ready|(?:(?:yeah|yes)[, ]+(?:and )?)?i (?:already (?:ate|finished)|(?:have )?finished(?: (?:it|cooking|the soup|dinner))?|am done cooking)|(?:we|i) already ate)(?=$|[.!?,; ]\s*(?:and\b|what\b|can\b|$))[.!?,;\s]*(?:and\s+)?(.*)$/i);
  if (finish) return { kind: 'finished', next: finish[1].trim() };
  if (/^(?:i (?:stopped making it|stopped cooking|gave up on it)|(?:let's|let us) make something else)[.!?]*$/i.test(text)) return { kind: 'ended', next: '' };
  if (/^(?:i'm back|i am back|resume(?: cooking| the cook)?|pick up where we left off)[.!?]*$/i.test(text)) return { kind: 'resume', next: '' };
  return null;
}

export function chloeOpening({ active, guide, outcome, dinner, returning, stocked, now = Date.now() }) {
  const cook = active || guide;
  if (cook?.title) {
    const recent = Number.isFinite(cook.updatedAt) && now - cook.updatedAt < RECENT_COOK;
    return { kind: recent ? 'resume' : 'check', line: recent
      ? `Want to finish ${cook.title}?`
      : `${cook.title} is paused.` };
  }
  if (outcome?.status === 'finished' && !outcome.reviewed && now - outcome.at < RECENT_OUTCOME) {
    return { kind: 'review', line: `How did ${outcome.title} turn out?` };
  }
  if (dinner?.title) return { kind: 'dinner', line: `You planned ${dinner.title} tonight. Want to make it?` };
  if (!returning && !stocked) return { kind: 'new', line: 'Hey, I’m Chloe. Want help deciding what to cook?' };
  return { kind: 'hello', line: returning ? 'Hey, welcome back. What sounds good today?' : 'Hey, what are you in the mood for?' };
}

/** @returns {'last-week' | 'recent' | 'current-step' | null} */
export function cookingMemoryIntent(message) {
  const text = String(message || '').trim().replace(/[’]/g, "'").replace(/^(?:hey[, ]+)?chloe[, ]+/i, '').replace(/[.!?]+$/, '');
  if (/^(?:what step am i on|what(?:'s| is) (?:my|the) current step|where am i in (?:this|the) recipe)$/i.test(text)) return 'current-step';
  if (/\bwhat step (?:am i|was i) on\b/i.test(text)) return 'current-step';
  if (/^what did (?:i|we) (?:cook|make) last week$/i.test(text)) return 'last-week';
  if (/^(?:what did (?:i|we) (?:cook|make) (?:recently|last)|(?:show|read) (?:me )?my cooking history)$/i.test(text)) return 'recent';
  return null;
}

export function cookingHistoryReply(outcomes, intent, now = new Date()) {
  if (!Array.isArray(outcomes)) return 'I couldn’t read your cooking history just now.';
  const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
  const lastWeek = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() - 7);
  const records = outcomes.filter(row => row?.status === 'finished' && typeof row.title === 'string' &&
    row.title.trim() && Number.isFinite(row.at) && row.at <= now.getTime() &&
    (intent !== 'last-week' || (row.at >= lastWeek.getTime() && row.at < startOfWeek.getTime())))
    .sort((a, b) => b.at - a.at);
  if (!records.length) return intent === 'last-week' ? 'You have no completed cooks recorded for last week.' : 'You have no completed cooks recorded yet.';
  const shown = records.slice(0, 5).map(row => {
    const date = new Date(row.at).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
    return `${row.title} on ${date}`;
  });
  const rest = records.length - shown.length;
  return `${intent === 'last-week' ? 'Last week you marked these cooks finished' : 'Your finished cooks'}: ${shown.join('; ')}.${rest ? ` And ${rest} more recorded.` : ''}`;
}

export function cookingStepReply(active, guide) {
  if (active?.title && Number.isInteger(active.step) && active.step >= 0) return `You’re on step ${active.step + 1} of ${active.title}.`;
  if (guide?.title && guide.lastStepSay) return `We were making ${guide.title}. The last step I gave you was: ${guide.lastStepSay}`;
  return 'I don’t have an active cooking step. Open a recipe or tell me what you’re making.';
}

/** Explicit consent for unsolicited meal prompts when Chloe opens. */
export function suggestionPreference(message) {
  const words = String(message || '').trim().toLowerCase().replace(/^(?:hey[, ]+)?chloe[, ]+/, '').replace(/[.!?]+$/, '');
  if (/^(?:please )?(?:stop suggesting (?:things|meals)(?: until i ask)?|turn off (?:proactive |meal )?suggestions|enable quiet mode)$/.test(words)) return 'quiet';
  if (/^(?:please )?(?:start suggesting (?:things|meals) again|turn on (?:proactive |meal )?suggestions|disable quiet mode)$/.test(words)) return 'enabled';
  return null;
}
