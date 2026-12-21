// Phase 1 conversation turns. These stay out of recipe search.
// A saved kitchen change, a price, or a started cook is never claimed here.

function fold(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @param {string} message
 * @param {{ dish?: string, pick?: string } | null} [previous]
 */
export function phase1Ask(message, previous = null) {
  const text = fold(message);
  if (!text) return null;
  const dish = String(previous?.dish || previous?.pick || '').trim();
  if (/^(?:um+|uh+|hmm+|erm+)(?: wait a second)?$/.test(text) || text === 'wait a second') {
    return { id: '01-wait', kind: 'chat', mode: 'clarify', line: 'I’m here. Take your time.' };
  }
  if (/^(?:dont|do not) start cooking$/.test(text)) {
    return {
      id: '01-hold',
      kind: 'chat',
      mode: previous?.mode === 'paused-speech' ? 'paused-speech' : 'general',
      dish,
      line: dish ? `I won’t start cooking ${dish}. Nothing new is started.` : 'I won’t start cooking. Nothing new is started.',
    };
  }
  if (text === 'where were we') {
    return {
      id: '01-recall',
      kind: 'chat',
      mode: 'general',
      dish,
      line: dish ? `We were on ${dish}. I can show it or pick up the step.` : 'We hadn’t picked a dish yet. Tell me what you want to cook.',
    };
  }
  if (/\b(?:ann|an) pale kreyol\b/.test(text) || text === 'pale kreyol') {
    return {
      id: '01-ht',
      kind: 'chat',
      mode: 'general',
      dish,
      line: dish ? `Wi, ann pale kreyòl. Nou sou ${dish}.` : 'Wi, ann pale kreyòl. Ki sa ou vle kwit?',
      constraints: { replyLanguage: 'ht' },
    };
  }
  return null;
}
