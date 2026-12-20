import { publishedRecipes } from './published-recipes.js';
import { dayLabel, nextWeekMonday, recipeIsVegetarian, weekDates } from '../shared/week-draft.js';

function copySlots(slots) {
  return Object.fromEntries(Object.entries(slots || {}).map(([day, slot]) => [day, { ...slot }]));
}

async function pickDinner(tools, { diet = '', avoid = [] } = {}) {
  const query = diet === 'vegetarian' ? 'vegetarian dinner' : 'dinner';
  let cards = [];
  if (tools?.search_recipes) {
    const found = await tools.search_recipes({ query, diet, meal: 'dinner' }).catch(() => null);
    cards = found?.recipes || [];
  }
  if (!cards.length) cards = await publishedRecipes({ q: query, meal: 'dinner' }).catch(() => []);
  for (const card of cards) {
    if (!card?.id || avoid.includes(card.id)) continue;
    const full = tools?.get_recipe ? await tools.get_recipe({ recipe_id: card.id }).catch(() => card) : card;
    if (!full?.id || avoid.includes(full.id)) continue;
    if (diet && !recipeIsVegetarian(full)) continue;
    return full;
  }
  return null;
}

function turn(reply, chefTurn, recipes = []) {
  return {
    reply,
    recipes,
    cooks: [],
    actions: [],
    used: recipes.length ? ['search_recipes'] : [],
    chefTurn,
  };
}

export async function completeWeekDraft({ packed, previous, tools, timeZone = 'America/New_York', now = new Date() }) {
  if (packed?.action === 'open') {
    const focus = packed.day || 'monday';
    const dates = weekDates(nextWeekMonday(now, timeZone));
    const slots = Object.fromEntries(Object.entries(dates).map(([day, date]) => [day, {
      status: day === focus ? 'draft' : 'open',
      meal: 'dinner',
      date,
      recipeId: '',
      title: '',
      vegetarian: null,
      pendingIdea: false,
    }]));
    return turn(
      `Next week starts Monday, ${dates.monday}, and runs through Sunday, ${dates.sunday}. ${dayLabel(focus)} dinner is the draft I’m focused on. Nothing is saved.`,
      { kind: 'week-plan', slots, focus, weekStart: dates.monday, pendingIdea: '', saved: false, displayOnly: true, pack: packed.id },
    );
  }

  const slots = copySlots(previous?.slots);
  const focus = previous?.focus || 'monday';
  if (!slots[focus]) return null;

  if (packed?.action === 'idea') {
    slots[focus] = { ...slots[focus], pendingIdea: true };
    return turn(
      `I’ll find a dinner for ${dayLabel(focus)}, ${slots[focus].date}. Name another day if you want that idea there instead. Nothing is saved.`,
      { ...previous, kind: 'week-plan', slots, focus, pendingIdea: focus, saved: false, displayOnly: true, pack: packed.id },
    );
  }

  if (packed?.action === 'move') {
    const day = packed.day;
    if (!slots[day]) return null;
    for (const name of Object.keys(slots)) slots[name] = { ...slots[name], pendingIdea: false };
    const recipe = await pickDinner(tools);
    if (!recipe?.id) {
      return turn(
        `I don’t have a published dinner for ${dayLabel(day)}, and I won’t invent one. ${dayLabel(focus)} is unchanged. Nothing is saved.`,
        { ...previous, kind: 'week-plan', slots, focus, pendingIdea: '', saved: false, displayOnly: true, pack: packed.id },
      );
    }
    slots[day] = {
      ...slots[day],
      status: 'draft',
      meal: 'dinner',
      recipeId: recipe.id,
      title: recipe.title,
      vegetarian: recipeIsVegetarian(recipe),
      pendingIdea: false,
    };
    return turn(
      `${dayLabel(day)}, ${slots[day].date}: ${recipe.title}. ${dayLabel(focus)} stays as it was. This plan is not saved.`,
      { ...previous, kind: 'week-plan', slots, focus: day, pendingIdea: '', saved: false, displayOnly: true, pack: packed.id },
      [recipe],
    );
  }

  if (packed?.action === 'diet') {
    const slot = slots[focus];
    if (!slot?.recipeId) {
      return turn(
        `${dayLabel(focus)} doesn’t have a dish yet, so a vegetarian flag on an empty slot doesn’t count. Nothing is saved.`,
        { ...previous, kind: 'week-plan', slots, focus, saved: false, displayOnly: true, pack: packed.id },
      );
    }
    const current = tools?.get_recipe
      ? await tools.get_recipe({ recipe_id: slot.recipeId }).catch(() => null)
      : null;
    const held = current?.id ? current : { id: slot.recipeId, title: slot.title, diet: slot.vegetarian ? ['Vegetarian'] : [] };
    if (recipeIsVegetarian(held)) {
      slots[focus] = { ...slot, title: held.title || slot.title, vegetarian: true };
      return turn(
        `${dayLabel(focus)} stays ${slots[focus].title}. It’s already vegetarian. The other days are unchanged, and the plan is not saved.`,
        { ...previous, kind: 'week-plan', slots, focus, saved: false, displayOnly: true, pack: packed.id },
        [held],
      );
    }
    const replacement = await pickDinner(tools, { diet: 'vegetarian', avoid: [slot.recipeId] });
    if (!replacement?.id) {
      return turn(
        `I couldn’t find a published vegetarian dinner to replace ${slot.title || 'that dish'}. ${dayLabel(focus)} is unchanged, and the plan is not saved.`,
        { ...previous, kind: 'week-plan', slots, focus, saved: false, displayOnly: true, pack: packed.id },
        [held],
      );
    }
    slots[focus] = {
      ...slot,
      recipeId: replacement.id,
      title: replacement.title,
      vegetarian: true,
    };
    return turn(
      `${dayLabel(focus)} is now ${replacement.title}, a vegetarian dinner. The other days are unchanged, and the plan is not saved.`,
      { ...previous, kind: 'week-plan', slots, focus, saved: false, displayOnly: true, pack: packed.id },
      [replacement],
    );
  }

  return null;
}
