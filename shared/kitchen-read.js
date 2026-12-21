import { foodKey } from './pantry-match.js';

function sameName(left, right) {
  return foodKey(left) === foodKey(right);
}

// A failed read is not an empty kitchen. Foods the cook stated in this conversation
// stay available for the cook even when nothing is saved.
/**
 * @param {{ off?: boolean, failed?: boolean, rows?: { name: string, amount?: string, unit?: string, stale?: string }[], stated?: string[] }} [input]
 */
export function kitchenReadResult({ off = false, failed = false, rows = [], stated = [] } = {}) {
  if (off) {
    return { ok: false, code: 'off', error: 'My Kitchen is switched off, so I cannot tell what you have. I will not guess.' };
  }
  if (failed) {
    return { ok: false, code: 'unavailable', error: 'I couldn’t check My Kitchen just now. That does not mean it is empty.' };
  }
  const saved = rows.filter((row) => row?.name).map((row) => ({
    name: row.name,
    amount: row.amount,
    unit: row.unit,
    ...(row.stale ? { stale: row.stale } : {}),
  }));
  const spoken = [...new Set(stated.map((name) => String(name || '').trim()).filter(Boolean))]
    .filter((name) => !saved.some((row) => sameName(row.name, name)))
    .map((name) => ({ name, stated: true }));
  return {
    ok: true,
    result: {
      status: saved.length ? 'stocked' : 'unlogged',
      saved_is_not_confirmed: true,
      items: [...saved, ...spoken],
    },
  };
}

export function kitchenReadSpeech(read) {
  if (!read?.ok) return read?.error || 'I couldn’t check My Kitchen just now. That does not mean it is empty.';
  const items = read.result?.items || [];
  const saved = items.filter((item) => !item.stated);
  const spoken = items.filter((item) => item.stated);
  const savedLine = saved.length
    ? `Saved in My Kitchen: ${saved.slice(0, 8).map((item) => item.name).join(', ')}.`
    : 'Nothing is saved in My Kitchen yet.';
  const spokenLine = spoken.length
    ? ` For this cook you also told me you have ${spoken.map((item) => item.name).join(', ')}. I have not saved those.`
    : '';
  return `${savedLine}${spokenLine}`;
}
