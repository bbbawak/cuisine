// Cues a new cook can see, taken only from words the step already uses.
// Nothing here invents a temperature, a time, or a sign of doneness.

const HEAT = [
  [/gentle simmer|simmer gently|boiling gently/gi, 'Gentle boil'],
  [/high heat|heat to high/gi, 'High heat'],
  [/medium heat|heat to medium/gi, 'Medium heat'],
  [/low heat|low flame|heat to low/gi, 'Low heat'],
  [/\bsteam/gi, 'Steam'],
];

const SENSES = /\b(smell|smells|firm|clean|soft|opaque|flake|flakes|pink|wet|toasted|bends?|pour|golden|brown|tender|slip|loosens?|cracking|splitting)\b/i;

function heatLabel(text) {
  const found = [];
  for (const [pattern, label] of HEAT) {
    pattern.lastIndex = 0;
    for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
      found.push({ index: match.index, label });
    }
  }
  found.sort((a, b) => a.index - b.index);
  const labels = [];
  for (const item of found) {
    if (labels[labels.length - 1] !== item.label) labels.push(item.label);
  }
  const kept = labels.includes('Steam') ? labels.filter((label) => label !== 'Gentle boil') : labels;
  return kept.join(', then ');
}

export function readStep(step) {
  const text = String(step || '').replace(/\s+/g, ' ').trim();
  const heat = heatLabel(text);
  const clauses = text.match(/\b(?:until|when)\b[^.]*/gi) || [];
  const ready = clauses.find((clause) => SENSES.test(clause)) || '';
  return {
    heat: heat,
    ready: ready ? ready.charAt(0).toUpperCase() + ready.slice(1).replace(/\.$/, '') : '',
  };
}
