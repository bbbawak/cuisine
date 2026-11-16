export const EVENT_TYPES = ['recipe.viewed', 'recipe.saved', 'cooking.started', 'cooking.completed', 'video.published', 'grocery.updated', 'meal_plan.opened', 'studio.ai_edit'];

export function cuisineEvent(input = {}) {
  const type = String(input.type || '');
  if (!EVENT_TYPES.includes(type)) throw new Error('That event is not recorded.');
  const entityId = String(input.entityId || '').slice(0, 80);
  const minute = Math.floor(Date.now() / 60000);
  return {
    id: String(input.id || `${type}:${entityId || 'none'}:${minute}`).slice(0, 120),
    type,
    actorId: String(input.actorId || '').slice(0, 80),
    entityType: String(input.entityType || '').slice(0, 40),
    entityId,
  };
}
