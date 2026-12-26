// Keep the requested cuisine, area, and intent when transitioning from voice into dining.
export function diningIntent(message) {
  const text = String(message || '').trim().replace(/[?!.]+$/, '');
  const match = text.match(/^(?:hey[,]? chloe[,]? )?(?:(?:can|could) you |please )?(?:find (?:me |us )?(?:a |an )?([^?.!]{0,45}?)\s*restaurants?|book (?:me |us )?(?:a )?(?:table|restaurant)|reserve (?:a )?table|plan (?:a )?date night|dinner out|order (?:restaurant food|takeout|takeaway))\b/i);
  if (!match) return null;
  const rest = text.slice(match[0].length).trim();
  const area = rest.match(/^(?:in|near|around)\s+(.+)$/i)?.[1]?.trim() || '';
  return { query: (match[1] || '').trim(), area: /^me$/i.test(area) ? '' : area.slice(0,80), mode: /\b(?:book|reserve)\b/i.test(match[0]) ? 'reserve' : /\border\b/i.test(match[0]) ? 'order' : 'find' };
}
