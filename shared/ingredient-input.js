import { foodKey } from './pantry-match.js';
// Names can be searched together; a quantity belongs to one ingredient only.
export function ingredientInput(text, previous = [], details = {}) {
  const names = [...new Map(String(text || '').split(/[,;\n]+/).map(name => name.trim()).filter(Boolean).map(name => [foodKey(name),name])).values()];
  if (!names.length) return previous;
  if (names.length > 1 && String(details.amount || '').trim()) throw new Error('Add one ingredient at a time when specifying an amount.');
  const replacing = new Set(names.map(foodKey));
  const keep = previous.filter(row => !replacing.has(foodKey(row.name)));
  if (keep.length + names.length > 100) throw new Error('Use up to 100 ingredients in one search.');
  return [...keep,...names.map((name,index)=>({id:`entered-${Date.now()}-${index}`,name,amount:names.length===1?String(details.amount||'').trim():'',unit:names.length===1?String(details.unit||'').trim():''}))];
}
