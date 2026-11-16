// A private cooking room is visible in full only to someone already in it.
export function isLiveMember(session, actorId) {
  const id = String(actorId || '');
  if (!id || !session) return false;
  return (session.people || []).some((person) => String(person.id) === id);
}

export function liveLobby(session) {
  return {
    code: session.code,
    recipeId: session.recipeId || '',
    kind: session.kind || 'private',
    kitchenId: '',
    step: session.step || 0,
    people: (session.people || []).map((person) => ({ name: person.name, role: person.role })),
    messages: [],
    comments: [],
    invites: [],
  };
}
