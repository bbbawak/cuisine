import { dateIndex } from './pantry-expiry.js';
const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
export function resolveWeekSlot(anchor, today, weekday) {
  const start = dateIndex(anchor);
  const current = dateIndex(today);
  const day = weekdays.indexOf(weekday);
  if (start === null || current === null || day < 0) return null;
  for (let index = 0; index < 7; index += 1) {
    const value = start + index;
    const date = new Date(value * 86400000);
    if (value >= current && date.getUTCDay() === day) return { day: index + 1, date: date.toISOString().slice(0, 10) };
  }
  return null;
}
