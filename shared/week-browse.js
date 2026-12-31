// Browsing other calendar weeks is a pure lookup. Persist only on explicit activation.
export function previewPlanWeek(target, active, history) {
  if (active?.start === target) return active;
  return (Array.isArray(history)?history:[]).find(item=>item?.start===target) || {start:target,days:[],cooked:[]};
}
export function archiveOnWeekActivation(active, target, history, savedAt) {
  const archive = (Array.isArray(history)?history:[]).filter(item=>item?.start!==target && item?.start!==active?.start);
  if (active?.days?.length && active.start!==target) archive.unshift({...active,savedAt});
  return archive.slice(0,6);
}
