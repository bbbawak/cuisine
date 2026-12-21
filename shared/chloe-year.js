// Year-one cook requests. Voice and typed chat share this read of the sentence.
// A reply that needs a recipe is finished by the agent after a catalog search.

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

function words(text) {
  return fold(text).split(' ').filter((word) => word.length > 2);
}

const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

function numberNear(text, pattern) {
  const found = text.match(pattern)?.[1];
  if (!found) return null;
  if (/^\d+$/.test(found)) return Number(found);
  return NUMBER_WORDS[found] || null;
}

export function yearAsk(message, previous = null) {
  const text = fold(message);
  if (!text) return null;
  const cook = previous?.cookYear || null;

  if (cook && /\brunning late\b/.test(text) && !/\bready\b/.test(text)) {
    return { action: 'late-ask' };
  }

  if (cook && /\brunning late\b/.test(text) && /\bready\b/.test(text)) {
    const late = text.match(/\bthe ([a-z ]{2,24}) is running late\b/)?.[1]?.trim() || 'the late dish';
    const ready = text.match(/\bthe ([a-z ]{2,24}) (?:is|are) ready\b/)?.[1]?.trim() || 'the finished dish';
    return { action: 'late', late, ready };
  }

  if (/\bstill hard\b/.test(text) || (/\btoo salty\b/.test(text) && /\b(?:15|fifteen) minutes\b/.test(text))) {
    return {
      action: 'recover',
      pans: [
        /\brice\b/.test(text) && /\bstill hard\b/.test(text) ? 'rice still hard' : '',
        /\bsauce\b/.test(text) && /\btoo salty\b/.test(text) ? 'sauce too salty' : '',
      ].filter(Boolean),
      minutes: /\b(?:15|fifteen)\b/.test(text) ? 15 : null,
    };
  }

  if (/\bwhole dinner ready at\b/.test(text)) {
    const readyAt = text.match(/\bready at ([a-z0-9 ]{1,16})/)?.[1]?.trim() || '';
    return { action: 'clock', dish: '', readyAt, servings: null, equipment: [], wants: [], askDishes: true };
  }

  if (/\b(?:ready at|dinner is at)\b/.test(text) && /\b(?:oven|burner)\b/.test(text)) {
    const readyAt = text.match(/\b(?:ready at|dinner is at) ([a-z0-9 ]{1,16})/)?.[1]?.trim() || '';
    const servings = numberNear(text, /\bfor (one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\b/);
    const equipment = [
      /\bone oven\b/.test(text) ? 'one oven' : '',
      /\btwo burners\b/.test(text) ? 'two burners' : '',
      /\bone burner\b/.test(text) ? 'one burner' : '',
    ].filter(Boolean);
    const dish = text.match(/\bmake ([a-z0-9 ]{3,80}?) for (?:one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2})\b/)?.[1]?.trim()
      || text.match(/\bi want the ([a-z0-9 ,]{3,80}?) ready at\b/)?.[1]?.trim()
      || '';
    return { action: 'clock', dish, readyAt, servings, equipment, wants: words(`${dish} ${text}`) };
  }

  if (/^use up\b/.test(text) && /\bby (monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(text)) {
    const day = text.match(/\bby (monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/)[1];
    const foods = text.replace(/^use up /, '').replace(/\bby (monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b.*/, '').replace(/\band\b/g, ',').split(',').map((item) => item.trim()).filter(Boolean);
    return { action: 'carryover', day, foods };
  }

  if (/\bof us are eating\b/.test(text) && /\bvegetarian\b/.test(text) && /\ballergy\b/.test(text)) {
    const people = numberNear(text, /\b(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2}) of us\b/) || 0;
    const vegetarian = numberNear(text, /\b(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2}) are vegetarian\b/) || 0;
    const allergy = text.match(/\b([a-z]+) allergy\b/)?.[1] || '';
    return { action: 'mixed', people, vegetarian, allergy };
  }

  if (/\bby feel\b/.test(text) && /\brecipe\b/.test(text)) {
    return { action: 'family' };
  }

  if (/\bphone locked\b/.test(text) || (/\btimer went off\b/.test(text) && /\bwhere was i\b/.test(text))) {
    const timer = text.match(/\bthe ([a-z ]{2,24}) timer went off\b/)?.[1]?.trim() || '';
    return { action: 'resume', timer };
  }

  if (/\bhave to leave\b/.test(text) && /\bwhats done and whats left\b/.test(text)) {
    const who = text.match(/\btell my ([a-z]+)\b/)?.[1] || 'the other cook';
    return { action: 'handoff', who };
  }

  if (/\blook at this\b/.test(text) && /\bshould i add\b/.test(text)) {
    const add = text.match(/\badd (?:more )?([a-z ]{2,24})/)?.[1]?.trim() || 'flour';
    return { action: 'camera', add };
  }

  if (/\bread the label\b/.test(text)) {
    const product = text.match(/\bthis ([a-z ]{2,32}) work\b/)?.[1]?.trim() || 'product';
    return { action: 'label', product };
  }

  if (/\bcheaper at\b/.test(text) && /\balready have\b/.test(text)) {
    const stores = [...text.matchAll(/\b(kroger|walmart|publix|aldi|target)\b/g)].map((match) => match[1]);
    const have = text.match(/\balready have ([a-z ]{2,40})/)?.[1]?.replace(/\band\b/g, ',').split(',').map((item) => item.trim()).filter(Boolean) || [];
    const dish = text.match(/\bis ([a-z ]{2,32}) cheaper\b/)?.[1]?.trim() || '';
    return { action: 'basket', stores, have, dish };
  }

  if (/\bmore people are coming\b/.test(text) && /\bstill have\b/.test(text)) {
    const extra = numberNear(text, /\b(one|two|three|four|five|six|seven|eight|nine|ten|\d{1,2}) more people\b/) || 0;
    const budget = text.match(/\bstill have (\d{1,4})\b/)?.[1] || '';
    const dropped = text.match(/\bthe ([a-z]+) is out\b/)?.[1] || '';
    return { action: 'rebuild', extra, budget, dropped };
  }

  if (/\bwhile im making this\b/.test(text) && /\bmeans\b/.test(text)) {
    const skill = text.match(/\bwhat ([a-z ]{2,32}) means\b/)?.[1]?.trim() || 'that step';
    return { action: 'skill', skill };
  }

  if (/\blast (monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\b/.test(text) && /\bagain\b/.test(text)) {
    const day = text.match(/\blast (monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\b/)[1];
    const note = /\bless heat\b/.test(text) ? 'less heat' : '';
    return { action: 'memory', day, note };
  }

  if (/\bversion i can make\b/.test(text) || (/\bwith groundnuts\b/.test(text) && /\bshow me\b/.test(text))) {
    const dish = text.match(/\bi want ([a-z0-9 ]{3,60}?) with\b/)?.[1]?.trim() || '';
    return { action: 'regional', dish, have: /\bwhat i have\b/.test(text), wants: words(text) };
  }

  return null;
}
