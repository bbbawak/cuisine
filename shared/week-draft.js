import { recipeFits } from './chloe-voice-pack.js';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function zonedDateParts(now = new Date(), timeZone = 'America/New_York') {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short',
  }).formatToParts(now).map((part) => [part.type, part.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: WEEKDAY[parts.weekday],
  };
}

/** Monday of the calendar week after the week that contains `now` in `timeZone`. */
export function nextWeekMonday(now = new Date(), timeZone = 'America/New_York') {
  const { year, month, day, weekday } = zonedDateParts(now, timeZone);
  const daysFromMonday = (weekday + 6) % 7;
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - daysFromMonday + 7);
  return date.toISOString().slice(0, 10);
}

export function weekDates(monday) {
  const [year, month, day] = String(monday || '').split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 1, day));
  return Object.fromEntries(DAYS.map((name, index) => {
    const date = new Date(start);
    date.setUTCDate(start.getUTCDate() + index);
    return [name, date.toISOString().slice(0, 10)];
  }));
}

export function recipeIsVegetarian(recipe) {
  const tagged = [].concat(recipe?.diet || []).join(' ');
  if (/\bvegan\b/i.test(tagged) || /\bvegetarian\b/i.test(tagged)) return true;
  return recipeFits(recipe, { diet: 'vegetarian' });
}

export function dayLabel(day) {
  const name = String(day || '');
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : '';
}
