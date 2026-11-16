// Shared wording for every recipe surface. A dish description names the food.
// AI assistance is said once, not pasted into the description.

const FILLER = [
  /one home version for this occasion\.?/gi,
  /not a claim (?:that )?this is the only dish people serve\.?/gi,
  /not a claim that this is the only traditional version\.?/gi,
  /a delicious dish enjoyed by many\.?/gi,
  /a traditional dish with many variations\.?/gi,
  /this recipe brings flavors together\.?/gi,
  /prepare the ingredients and cook until done\.?/gi,
  /follow the written instructions\.?/gi,
  /no published recipe yet\.?/gi,
];

export function hasGenericFiller(text) {
  const value = String(text || '');
  return FILLER.some((pattern) => pattern.test(value));
}

export function dishDescription(recipe = {}) {
  let text = String(recipe.description || '').replace(/\s+/g, ' ').trim();
  text = text.replace(/^(?:AI-assisted draft[^.]*\.\s*)+/i, '');
  for (const pattern of FILLER) text = text.replace(pattern, '');
  text = text.replace(/\bNot kitchen-tested\.?/gi, '');
  text = text.replace(/\s{2,}/g, ' ').replace(/\s+([,.])/g, '$1').replace(/^[,.\s]+|[,.\s]+$/g, '').trim();
  if (text && !/[.!?]$/.test(text)) text += '.';
  return text;
}

export function genericOrigin(note) {
  const text = String(note || '').trim();
  if (!text) return true;
  return hasGenericFiller(text) && dishDescription({ description: text }).length < 40;
}

export function sourceName(url) {
  try {
    const host = new URL(String(url)).hostname.replace(/^www\./, '');
    if (host.endsWith('fda.gov')) return 'U.S. FDA';
    if (host.endsWith('usda.gov') || host.includes('fsis.usda.gov') || host.endsWith('ask.fsis.usda.gov')) return 'USDA';
    if (host.endsWith('gov.uk')) return 'UK Food Standards Agency';
    return host;
  } catch {
    return 'Source';
  }
}
