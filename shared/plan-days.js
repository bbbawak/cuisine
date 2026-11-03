// Convert chosen calendar weekdays (Sunday=0) into the plan's 1-based day slots.
export function selectedPlanDays(start, weekdays, count = 7) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(start))) return [];
  const first = new Date(`${start}T12:00:00Z`);
  if (!Number.isFinite(first.getTime()) || first.toISOString().slice(0, 10) !== start) return [];
  const selected = new Set((Array.isArray(weekdays) ? weekdays : []).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6));
  return Array.from({ length: Math.min(7, Math.max(0, Math.floor(Number(count) || 0))) }, (_, index) => index)
    .filter((index) => selected.has((first.getUTCDay() + index) % 7)).map((index) => index + 1);
}
