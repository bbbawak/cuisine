import { describeCookingRequest, interpretCookingRequest } from '../../shared/cooking-intent';

type CookingRequest = ReturnType<typeof interpretCookingRequest> & { sentence: string };

let previous: ReturnType<typeof interpretCookingRequest> | null = null;

// Remembers the last dish in this tab so "add chicken" changes that request.
export function cookingQuery(text: string): CookingRequest {
  const next = interpretCookingRequest(text, previous);
  if (next.intent === 'find_or_create_recipe' && (next.dish || next.required.length)) previous = next;
  const sentence = next.intent === 'find_or_create_recipe' && (next.constrained || next.followUp) ? describeCookingRequest(next) : text.trim();
  return { ...next, sentence };
}
