const DAY = 86400000;
export function dateIndex(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date.getTime() / DAY : null;
}
export function pantryExpiries(items, now = new Date(), within = 3) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY;
  return items.flatMap(({ id, name, expires }) => {
    const date = dateIndex(expires);
    if (date === null || date - today > within) return [];
    return [{ id, name, date: expires, days: date - today }];
  }).sort((a, b) => a.days - b.days || a.name.localeCompare(b.name));
}
export function expiryAlertKey(item) {
  return JSON.stringify([item.id, item.date, item.days < 0 ? 'past' : item.days === 0 ? 'today' : 'soon']);
}
