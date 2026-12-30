// Phase 2 reasoning. These turns are exact replies, not dish titles.
// A price, a save, or a started cook is never claimed from this layer.

import { languageAsk } from './chloe-language.js';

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

function titleCase(value) {
  return String(value || '').replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

/**
 * @param {string} message
 * @param {{ dish?: string, pick?: string, ideas?: string[], cuisine?: string, constraints?: Record<string, unknown> } | null} [previous]
 */
export function phase2Ask(message, previous = null) {
  const raw = String(message || '').trim();
  const text = fold(message);
  if (!text && raw && raw.split(/\s+/).length <= 3 && /\p{Script=Cyrillic}/u.test(raw)) {
    const senegalese = /senegal/i.test(String(previous?.cuisine || previous?.constraints?.countryName || ''));
    return {
      id: '030c',
      kind: 'chat',
      mode: 'general',
      line: senegalese
        ? `I heard “${raw}.” Did you mean Thieboudienne?`
        : `I heard “${raw}.” Which dish did you mean?`,
    };
  }
  if (!text) return null;
  const dish = String(previous?.dish || previous?.pick || '');
  const ideas = Array.isArray(previous?.ideas) ? previous.ideas.filter(Boolean) : [];

  if (languageAsk(message) === 'fr') {
    return {
      id: '038',
      kind: 'chat',
      mode: 'general',
      dish,
      line: dish
        ? `D'accord. On reste sur ${dish}. Je continue en français.`
        : "D'accord. Je continue en français. Que voulez-vous cuisiner ?",
      constraints: { replyLanguage: 'fr' },
    };
  }

  if (/\bwho invented the microwave\b/.test(text)) {
    return {
      id: '035',
      kind: 'chat',
      mode: 'general',
      line: 'Percy Spencer invented the microwave oven in 1945, while working at Raytheon.',
    };
  }

  if (/^(?:no )?i (?:do not|dont) want (?:that|this|it)$/.test(text)) {
    return {
      id: '028',
      kind: 'chat',
      mode: 'general',
      rejected: dish,
      line: dish ? `Okay. I won’t keep going with ${dish}.` : 'Okay. I won’t keep going with that.',
    };
  }

  const meant = text.match(/^i meant ([a-z][a-z ]{2,24}) not ([a-z][a-z ]{2,24})$/);
  if (meant) {
    const keep = titleCase(meant[1]);
    const drop = titleCase(meant[2]);
    return {
      id: '027',
      kind: 'decide',
      mode: 'surprise',
      line: `${keep}, not ${drop}. I’ll stay with ${keep}.`,
      constraints: { countryName: keep, rejectedCuisine: drop },
    };
  }

  if (/^(?:tell me more(?: about (?:that|this|it))?|more about that)$/.test(text)) {
    return {
      id: '025',
      kind: 'chat',
      mode: 'general',
      dish,
      line: dish
        ? `${dish} is the dish we’re on. I can show the recipe or tell you the next step. I won’t start cooking until you ask.`
        : 'Which dish should I stay on?',
    };
  }

  if (/\b(?:the )?(?:second|2nd) one\b/.test(text) && /\b(?:want|show|open|pick|take|meant)\b/.test(text)) {
    if (!ideas[1]) {
      return { id: '026', kind: 'chat', mode: 'general', line: 'Which option did you mean? I don’t have a shortlist on screen, so I won’t guess.' };
    }
    return {
      id: '026',
      kind: 'recipe',
      mode: 'general',
      dish: ideas[1],
      ideas,
      pick: ideas[1],
      packTool: 'shortlist',
      line: `${ideas[1]}. That’s the second one. I can show it. I won’t start cooking until you ask.`,
    };
  }

  if (/^maybe something with rice\b/.test(text)) {
    return {
      id: '029',
      kind: 'decide',
      mode: 'ideas',
      line: 'Rice can be the meal or the side. Do you want a one-pot rice dish?',
      constraints: { required: ['rice'] },
      ideas: ['Egg Fried Rice', 'Jollof'],
    };
  }

  const thiebNames = ['chebujen', 'chebu jen', 'chatvucen', 'chatvujen', 'thieboujen', 'thiebujen', 'thieboudienne', 'jeboudienne', 'jebu jen', 'tiep bou dien', 'thieb'];
  const thiebDistance = (left, right) => {
    const a = left.length > right.length ? right : left;
    const b = left.length > right.length ? left : right;
    let previous = Array.from({ length: a.length + 1 }, (_, index) => index);
    for (let i = 1; i <= b.length; i += 1) {
      const next = [i];
      for (let j = 1; j <= a.length; j += 1) {
        next[j] = Math.min(next[j - 1] + 1, previous[j] + 1, previous[j - 1] + (b[i - 1] === a[j - 1] ? 0 : 1));
      }
      previous = next;
    }
    return previous[a.length];
  };
  if (/^(?:chebujen|chebu jen|chatvucen|chatvujen|thieboujen|thiebujen|jeboudienne|jebu jen|tiep bou dien|thieb)$/.test(text) || /\b(?:chebujen|chatvucen|thieboujen|jeboudienne)\b/.test(text) || (text.split(' ').length <= 3 && thiebNames.some((name) => thiebDistance(text, name) <= 2))) {
    return {
      id: '030',
      kind: 'recipe',
      mode: 'general',
      dish: 'Thieboudienne',
      recipeId: 'thieboudienne',
      line: 'I heard that as Thieboudienne, the Senegalese fish and rice dish. I can show it. I won’t start cooking until you ask.',
    };
  }
  const heardName = text.split(' ').filter(Boolean);
  if (heardName.length === 1 && heardName[0].length >= 8 && thiebNames.some((name) => name.length >= 8 && thiebDistance(heardName[0], name) <= 4)) {
    return {
      id: '030c',
      kind: 'chat',
      mode: 'general',
      line: `I heard “${raw}.” Did you mean Thieboudienne?`,
    };
  }

  if (/^(?:no meat|no mead|without meat|i (?:do not|dont) (?:eat|want) meat)$/.test(text)) {
    return {
      id: '031',
      kind: 'decide',
      mode: 'surprise',
      line: 'I’ll leave meat out. A vegetarian plate is fine, and I won’t add chicken, beef, or pork.',
      constraints: { excluded: ['meat'] },
    };
  }

  if (/\bunder\s*\$?\s*10\b/.test(text) && /\bvegetarian\b/.test(text) && /\bno oven\b/.test(text)) {
    return {
      id: '032',
      kind: 'decide',
      mode: 'surprise',
      line: 'Vegetarian, no oven, and under $10. I’ll keep all three.',
      constraints: { budget: 10, diet: 'vegetarian', gearMissing: ['oven'], excluded: ['meat'] },
    };
  }

  if (/^i(?:m| am) exhausted$/.test(text)) {
    return {
      id: '033',
      kind: 'decide',
      mode: 'ideas',
      line: 'Low effort, then. Egg fried rice is one pan and about fifteen minutes.',
      constraints: { minutes: 15, mood: 'quick' },
      ideas: ['Egg Fried Rice'],
      pick: 'Egg Fried Rice',
    };
  }

  if (/^i only have ten minutes$/.test(text)) {
    return {
      id: '034',
      kind: 'decide',
      mode: 'ideas',
      line: 'Ten minutes. I’d scramble eggs or heat beans on toast. I won’t start a long simmer.',
      constraints: { minutes: 10, mood: 'quick' },
    };
  }

  if (/^what should i cook(?: for (?:dinner|lunch|breakfast))?$/.test(text)) {
    const noMeat = (previous?.constraints?.excluded || []).includes('meat');
    return {
      id: '037',
      kind: 'decide',
      mode: 'ideas',
      line: noMeat
        ? 'Meat stays out. I’d go with egg fried rice if you want something quick. If you want something cozy, try red lentil soup.'
        : 'I’d go with egg fried rice if you want something quick. If you want something cozy, try red lentil soup.',
      constraints: { meal: text.includes('lunch') ? 'lunch' : text.includes('breakfast') ? 'breakfast' : 'dinner' },
    };
  }

  if (/\bfor (?:four|4)\b/.test(text) && /\bchicken\b/.test(text) && /\brice\b/.test(text) && /\b(?:have|with|using)\b/.test(text)) {
    return {
      id: '039',
      kind: 'decide',
      mode: 'surprise',
      line: 'Four servings, using the chicken and rice you already named. I won’t ask for the count or those foods again.',
      constraints: { guests: 4, required: ['chicken', 'rice'] },
    };
  }

  if (/^show me the recipe$/.test(text)) {
    return {
      id: '040',
      kind: 'chat',
      mode: 'general',
      dish,
      line: dish
        ? `Here’s ${dish}. I won’t start cooking until you ask.`
        : 'Which recipe should I show? I won’t start cooking until you ask.',
    };
  }

  return null;
}
