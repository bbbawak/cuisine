// Identification and checks around a generated recipe.
// A passing check is not a kitchen test and is not proof that a dish is traditional.

import { applySafeCorrections, assessRecipe } from './recipe-quality.js';
import { parseQuantity } from './pantry-match.js';
import { stemWord } from './word-stem.js';

const EXTRA = new Set(['hearty', 'classic', 'simple', 'easy', 'homemade', 'home', 'style', 'best']);
const POULTRY = /\b(chicken|turkey|duck)\b/i;
const TEMP = /\b(74\s*°?\s*c|165\s*°?\s*f)\b/i;

const DISTINCTIONS = [
  {
    names: ['chicken dumpling soup', 'chicken and dumpling soup'],
    not: ['chicken and dumplings'],
    note: 'Chicken dumpling soup is a soup. Chicken and dumplings is a different dish.',
  },
  {
    names: ['eru'],
    not: ['okok'],
    note: 'The published Eru recipe is one Southwest Cameroon home method. This page does not call that dish Okok.',
  },
  {
    names: ['domoda', 'tio durango'],
    not: ['groundnut soup', 'peanut soup', 'maafe'],
    note: 'Domoda is a Gambian groundnut stew. It is not groundnut soup, peanut soup, or maafe. Use groundnuts or peanut butter, with an amount.',
  },
];

export function foldDish(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(a|an|the|and|with|of)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wordsOf(value) {
  return foldDish(value).split(' ').filter((word) => word && !EXTRA.has(word));
}

function stem(words) {
  return words.map((word) => stemWord(word));
}

export function sameDish(left, right) {
  const a = stem(wordsOf(left));
  const b = stem(wordsOf(right));
  if (!a.length || !b.length) return false;
  if (a.includes('soup') !== b.includes('soup')) return false;
  const leftText = a.join(' ');
  const rightText = b.join(' ');
  // Whole words only: "Puri" is not "Khachapuri", and "Eru" is not "Peru".
  const padded = (text) => ` ${text} `;
  return leftText === rightText || padded(leftText).includes(padded(rightText)) || padded(rightText).includes(padded(leftText));
}

export function identifyDish(query) {
  const name = String(query || '').trim().slice(0, 120);
  const folded = foldDish(name);
  const words = folded.split(' ').filter(Boolean);
  const intent = [
    words.includes('vegetarian') || words.includes('vegan') ? words.find((word) => word === 'vegetarian' || word === 'vegan') : '',
    words.includes('quick') || words.includes('fast') ? 'quick' : '',
    words.includes('traditional') ? 'traditional' : '',
    words.includes('modern') ? 'modern' : '',
  ].filter(Boolean);
  const distinction = DISTINCTIONS.find((item) => item.names.some((label) => sameDish(name, label)) || item.not.some((label) => sameDish(name, label)));
  const constraints = [];
  if (distinction) constraints.push(distinction.note);
  if (intent.includes('traditional') || intent.includes('modern')) {
    constraints.push('Do not call this version traditional, authentic, or original. Describe one home version.');
  }
  if (POULTRY.test(name)) constraints.push('Poultry must be cooked to 74°C / 165°F. Color alone is not doneness.');
  return { name, intent, constraints, distinction: distinction?.note || '' };
}

export function retrieveEvidence(query, records = []) {
  const sources = [];
  for (const record of records) {
    if (!record || typeof record !== 'object') continue;
    if (record.kind === 'catalog' && sameDish(query, record.title)) {
      sources.push({ kind: 'catalog', id: String(record.id || ''), title: String(record.title || ''), ...(record.anchor || {}) });
    }
    if (record.kind === 'shared-food' && (record.names || []).some((label) => sameDish(query, label) || foldDish(query).includes(foldDish(label)))) {
      sources.push({ kind: 'shared-food', name: String(record.name || ''), constraint: String(record.must || ''), note: String(record.note || '') });
    }
  }
  const note = sources.length
    ? 'The only evidence used is a record already stored in Cuisine. No outside page was opened, and this is not a kitchen test.'
    : 'No stored culinary source matched this dish. No outside source was cited.';
  return { sources, note };
}

function poultryNote(recipe) {
  const blob = `${recipe?.title || ''} ${(recipe?.ingredients || []).map((item) => item.name).join(' ')} ${(recipe?.steps || []).join(' ')} ${(recipe?.safetyNotes || []).join(' ')}`;
  if (!POULTRY.test(blob) || TEMP.test(blob)) return '';
  return 'Cook chicken, turkey, or duck to 74°C / 165°F in the center. Color alone does not show that it is done.';
}

function dimension(findings, codes) {
  const hit = findings.filter((finding) => codes.includes(finding.code));
  if (hit.some((finding) => finding.severity === 'critical')) return 'fail';
  if (hit.some((finding) => finding.severity === 'major' || finding.severity === 'review')) return 'review';
  return 'pass';
}

function sourceFindings(recipe, evidence) {
  const findings = [];
  const ingredients = recipe.ingredients || [];
  for (const source of evidence.sources || []) {
    if (source.kind !== 'catalog') continue;
    if (source.servings && Number(recipe.servings) !== Number(source.servings)) {
      findings.push({ severity: 'critical', code: 'source-yield', message: `The source version serves ${source.servings}. Check the base recipe yield.` });
    }
    for (const requirement of source.requirements || []) {
      const expected = foldDish(requirement.ingredient);
      const item = ingredients.find((entry) => foldDish(entry.name) === expected);
      if (expected && !item) {
        const substitutes = (requirement.substitutes || []).map(foldDish);
        const replacement = ingredients.find((entry) => substitutes.includes(foldDish(entry.name)));
        findings.push({
          severity: 'critical', code: replacement ? 'unsupported-substitution' : 'source-ingredient-missing',
          message: replacement ? `${replacement.name} is unsupported in this version. Use ${requirement.ingredient}.` : `This version requires ${requirement.ingredient}.`,
        });
      }
      if (item && requirement.preparation && !String(item.preparation || item.note || '').trim()) {
        findings.push({ severity: 'critical', code: 'ingredient-preparation', message: `${item.name}: ${typeof requirement.preparation === 'string' ? requirement.preparation : 'Specify the ingredient form and preparation.'}` });
      }
      if (item && requirement.amount != null && (
        parseQuantity(item.amount) !== parseQuantity(requirement.amount) || foldDish(item.unit) !== foldDish(requirement.unit)
      )) {
        findings.push({ severity: 'critical', code: 'source-quantity', message: `${item.name} should use ${requirement.amount} ${requirement.unit} in the source version.` });
      }
    }
  }
  const steps = (recipe.steps || []).map(String);
  for (const item of ingredients) {
    if (!/^reserved\b.*\b(?:liquid|juices|water|drippings|stock|broth)\b/i.test(item.name)) continue;
    const note = String(item.preparation || item.note || '');
    if (/\b(?:start with|use leftover|previously saved|store[- ]bought|buy)\b/i.test(note)) continue;
    const firstUse = steps.findIndex((step) => /\breserved\b.*\b(?:liquid|juices|water|drippings|stock|broth)\b/i.test(step));
    const preceding = firstUse < 0 ? steps : steps.slice(0, firstUse);
    if (!preceding.some((step) => /\b(?:save|reserve|set aside|keep|collect)\b.*\b(?:liquid|juices|water|drippings|stock|broth)\b/i.test(step))) {
      findings.push({ severity: 'critical', code: 'missing-subpreparation', message: `${item.name} needs an earlier step that produces and reserves it, or an explicit starting-input instruction.` });
    }
  }
  return findings;
}

export function validateRecipe(recipe, evidence = { sources: [], note: '' }) {
  const corrected = applySafeCorrections(recipe || {});
  const changes = [...corrected.changes];
  let next = corrected.recipe;
  const safety = poultryNote(next);
  if (safety) {
    next = { ...next, safetyNotes: [...new Set([...(next.safetyNotes || []), safety])] };
    changes.push({ code: 'poultry-temperature', message: 'Added the 74°C / 165°F poultry temperature because the method did not state one. The steps were not rewritten.' });
  }
  const assessed = assessRecipe(next);
  const sourceIssues = sourceFindings(next, evidence);
  const quality = sourceIssues.length
    ? { ...assessed, status: 'blocked', findings: [...assessed.findings, ...sourceIssues] }
    : assessed;
  const findings = quality.findings;
  const scores = {
    ingredients: dimension(findings, ['incomplete', 'ingredient-unused', 'step-ingredient']),
    quantities: dimension(findings, ['amount-missing']),
    instructions: dimension(findings, ['filler-steps', 'filler-step', 'heat-missing', 'doneness-missing']),
    timing: dimension(findings, ['time-mismatch', 'time-missing']),
    safety: dimension(findings, ['food-safety', 'temperature', 'raw-fish-safety']),
    evidence: evidence.sources?.some((source) => source.kind === 'catalog') ? 'stored-recipe' : evidence.sources?.length ? 'constraint-only' : 'none',
    culture: findings.some((finding) => finding.code === 'authenticity') ? 'review' : 'unchecked',
    pantry: 'not-checked',
  };
  const blocked = quality.status === 'blocked';
  const evidenceChecked = scores.evidence === 'stored-recipe' && quality.status === 'pass';
  const label = blocked ? '' : evidenceChecked ? 'AI-generated, evidence-checked'
    : quality.status === 'pass' ? 'AI-validated, not kitchen-tested' : 'AI-generated, unverified';
  return {
    recipe: next,
    quality,
    changes,
    scores,
    label,
    confidence: blocked ? 'blocked' : evidenceChecked ? 'evidence-checked' : quality.status === 'pass' ? 'ai-validated' : 'unverified',
    evidence,
    proof: 'These checks assess the written recipe. It is not kitchen-tested and is not a traditional or verified recipe on the strength of these checks.',
  };
}

const NOT_METHOD = new Set(['image-missing', 'image-generated', 'image-credit', 'duplicate', 'image-shared', 'alias']);
const COST = { critical: 8, major: 3, review: 1, minor: 0 };

// Lower is more accurate. A missing photograph does not count against the method.
export function accuracyCost(result) {
  return (result?.quality?.findings || []).reduce((sum, finding) => sum + (NOT_METHOD.has(finding.code) ? 0 : COST[finding.severity] || 0), 0);
}

const RANK = { critical: 3, major: 2, review: 1, minor: 0 };

// The model does not choose the label. A missing defining ingredient keeps the recipe in review.
export function applyDefiningConstraint(checked, food, met) {
  if (!food || met) return checked;
  const findings = [...(checked.quality?.findings || []), {
    severity: 'major',
    code: 'defining-ingredient',
    message: `${food.name} needs ${food.must}.`,
  }];
  const worst = findings.reduce((best, finding) => Math.max(best, RANK[finding.severity] || 0), 0);
  const status = worst >= 3 ? 'blocked' : worst >= 1 ? 'review' : 'pass';
  const blocked = status === 'blocked';
  return {
    ...checked,
    quality: { ...checked.quality, status, findings },
    scores: { ...checked.scores, culture: 'review' },
    label: blocked ? '' : status === 'pass' ? 'AI-validated, not kitchen-tested' : 'AI-generated, needs review',
    confidence: blocked ? 'blocked' : status === 'pass' ? 'ai-validated' : 'needs-review',
  };
}

export function moreAccurate(current, next) {
  if (!next) return current;
  if (!current) return next;
  return accuracyCost(next) < accuracyCost(current) ? next : current;
}

export function validationRecord(result, model = '') {
  return {
    label: result.label,
    confidence: result.confidence,
    status: result.quality?.status || '',
    model: String(model || ''),
    checkedAt: new Date().toISOString(),
    evidenceNote: result.evidence?.note || '',
    sources: result.evidence?.sources || [],
    scores: result.scores,
    changes: result.changes,
    findings: (result.quality?.findings || []).map((finding) => ({ severity: finding.severity, code: finding.code, message: finding.message })),
    proof: result.proof,
  };
}
