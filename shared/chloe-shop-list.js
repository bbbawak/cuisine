import { foldText } from './search-text.js';
import { foodKey } from './pantry-match.js';
import { phase4Ask } from './chloe-phase4.js';

const COUNTS = { a: '1', an: '1', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12' };
const UNITS = { gallon: 'gallon', gallons: 'gallon', lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb', oz: 'oz', ounce: 'oz', ounces: 'oz', bag: 'bag', bags: 'bag', piece: 'piece', pieces: 'piece' };

function clean(message) {
  return foldText(message).replace(/^(?:please|chloe|hey chloe)\s+/, '').trim();
}

function foodName(value) {
  return String(value || '').replace(/^(?:the|some)\s+/, '').replace(/\s+i already have(?: some)?$/, '').trim();
}

function sameFood(left, right) {
  const a = foodKey(left);
  const b = foodKey(right);
  return Boolean(a && b && (a === b || a.includes(b) || b.includes(a)));
}

/** Spoken edits to the open checklist. Prices are never invented here. */
export function shopUtterance(message) {
  if (phase4Ask(message)) return null;
  const text = clean(message);
  if (!text || /\b(?:captions?|voice ?over|subtitles?|video clips?|reels?|transitions?|soundtrack)\b/.test(text)) return null;
  if (/^(?:what s next|what is next)$/.test(text)) return { kind: 'next' };
  if (/^(?:am i missing anything|what s left|what is left|what do i still need)$/.test(text)) return { kind: 'missing' };
  if (/^how much have i spent$/.test(text)) return { kind: 'spent' };
  if (/^(?:i m|i am) done shopping$/.test(text)) return { kind: 'done' };
  const count = text.match(/^how (?:many|much) (.+?) do i need$/);
  if (count) return { kind: 'quantity', name: foodName(count[1]) };
  const got = text.match(/^(?:i got|got|mark) (?!any\b)(?:the )?(.+)$/);
  if (got) return { kind: 'bought', name: foodName(got[1]) };
  const remove = text.match(/^(?:remove|take off|delete) (?:the )?(.+)$/);
  if (remove) return { kind: 'remove', name: foodName(remove[1]) };
  // Folding the text drops commas, so they become "and" first: "eggs, milk and bread" is three foods.
  const add = clean(String(message).replace(/\s*,\s*(?:and\s+)?/gi, ' and ')).replace(/^and /, '').match(/^(?:add|put) (.+?)(?: to (?:my |the )?(?:grocery |shopping )?list)?$/);
  if (add && !/\b(?:kroger|cart|coupon)\b/.test(add[1])) return { kind: 'add', parts: add[1].split(/(?<!\b(?:mac|macaroni|half))\s+and\s+/).map(foodName).filter(Boolean) };
  return null;
}

function parsedItem(part) {
  const match = part.match(/^(?:(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+)?(?:(gallons?|lbs?|pounds?|oz|ounces?|bags?|pieces?)\s+of\s+)?(.+)$/);
  const name = foodName(match?.[3] || part);
  const count = match?.[1] ? (COUNTS[match[1]] || match[1]) : '';
  const unit = match?.[2] ? (UNITS[match[2]] || match[2]) : '';
  return { name, amount: [count, unit].filter(Boolean).join(' ') };
}

function line(item) {
  return [item.amount, item.name].filter(Boolean).join(' ');
}

/**
 * Apply one spoken edit. `changed` is true only when the saved items differ.
 * The spoken line uses names, amounts, and recorded prices from `items`.
 */
export function applyShopList(items, utterance) {
  const list = Array.isArray(items) ? items.map((item) => ({ ...item })) : [];
  const open = list.filter((item) => item?.name && !item.done);
  if (!utterance) return { items: list, changed: false, say: 'I didn’t change the grocery list.' };
  if (utterance.kind === 'next') {
    return { items: list, changed: false, say: open[0] ? `Next is ${line(open[0])}.` : 'Nothing is left unchecked on this list.' };
  }
  if (utterance.kind === 'missing') {
    return { items: list, changed: false, say: open.length ? `Still to buy: ${open.map(line).join(', ')}.` : 'Nothing is left unchecked on this list.' };
  }
  if (utterance.kind === 'quantity') {
    const found = list.find((item) => sameFood(item.name, utterance.name));
    return { items: list, changed: false, say: found ? `${found.name} is listed as ${found.amount || 'an amount that was not recorded'}.` : `${utterance.name} is not on this list.` };
  }
  if (utterance.kind === 'spent') {
    const priced = list.filter((item) => Number.isFinite(Number(item.price)) && Number(item.price) > 0);
    if (!priced.length) return { items: list, changed: false, say: 'No prices are recorded on this list, so I won’t invent a total.' };
    const total = priced.reduce((sum, item) => sum + Number(item.price), 0);
    return { items: list, changed: false, say: `The recorded prices add up to $${total.toFixed(2)}. That uses only prices saved on these items.` };
  }
  if (utterance.kind === 'done') {
    return { items: list, changed: false, say: open.length ? `${open.length} item${open.length === 1 ? '' : 's'} still unchecked: ${open.map((item) => item.name).join(', ')}.` : 'Every item on this list is checked.' };
  }
  if (utterance.kind === 'bought') {
    const hit = list.find((item) => sameFood(item.name, utterance.name) && !item.done);
    if (!hit) return { items: list, changed: false, say: `${utterance.name} is not an unchecked item on this list.` };
    hit.done = true;
    return { items: list, changed: true, say: `I marked ${hit.name} as bought.` };
  }
  if (utterance.kind === 'remove') {
    const next = list.filter((item) => !sameFood(item.name, utterance.name));
    if (next.length === list.length) return { items: list, changed: false, say: `${utterance.name} is not on this list.` };
    return { items: next, changed: true, say: `I removed ${utterance.name} from the grocery list.` };
  }
  if (utterance.kind === 'add') {
    const added = [];
    const already = [];
    for (const part of utterance.parts || []) {
      const item = parsedItem(part);
      if (!item.name) continue;
      if (list.some((row) => sameFood(row.name, item.name))) already.push(item.name);
      else {
        list.push({ id: `shop-${foodKey(item.name) || item.name}-${list.length}`, name: item.name, amount: item.amount, done: false });
        added.push(line(item));
      }
    }
    const bits = [];
    if (added.length) bits.push(`I added ${added.length > 2 ? `${added.slice(0, -1).join(', ')} and ${added[added.length - 1]}` : added.join(' and ')} to the grocery list.`);
    if (already.length) bits.push(`${already.join(' and ')} ${already.length === 1 ? 'is' : 'are'} already on the list.`);
    return { items: list, changed: added.length > 0, say: bits.join(' ') || 'I didn’t add anything.' };
  }
  return { items: list, changed: false, say: 'I didn’t change the grocery list.' };
}

/** Retailer actions this server cannot confirm. No price, coupon, slot, or order is stated. */
export function commerceBlock(message) {
  const text = clean(message);
  if (!text) return '';
  if (/\b(?:apply|use) (?:the |that |a )?coupon\b/.test(text)) return 'I can’t apply a coupon from here. No retailer account confirmed one.';
  if (/\b(?:pickup slot|find a pickup|pickup tomorrow|arrange pickup)\b/.test(text)) return 'I can’t see pickup times. No pickup slot was reserved.';
  if (/\b(?:when will my groceries arrive|track (?:my |the )?order|where is my order)\b/.test(text)) return 'I don’t have an order to track. Nothing was placed from Cuisine.';
  if (/\bwhat s on sale\b|\bweekly (?:deals|ads|promotions)\b/.test(text)) return 'I won’t list this week’s sales unless a store response includes them. Name one food and a ZIP if you want that item checked.';
  if (/\b(?:member|membership) (?:price|discount)\b|\bonly for (?:kroger )?members\b/.test(text)) return 'I won’t call a price members-only unless the store response says that.';
  if (/\bthey don t have\b/.test(text)) return 'I’ll leave that item on the list. Name the replacement to add. I won’t invent a price for one.';
  if (/\b(?:get (?:these|them|everything) delivered|arrange delivery|groceries delivered)\b/.test(text)) return 'Delivery isn’t connected from Cuisine. I won’t say an order was placed.';
  return '';
}
