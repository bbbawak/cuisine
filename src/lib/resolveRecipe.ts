import { interpretCookingRequest } from '../../shared/cooking-intent';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

export type ResolutionChoice = { name: string; label?: string; query?: string; kind?: string };
export type ResolvedRecipe = { id?: string; title?: string; persisted?: boolean };
export type Resolution = {
  status: 'ready' | 'resolving' | 'validating' | 'failed' | 'needs_clarification';
  recipe?: ResolvedRecipe | null;
  recipes?: ResolvedRecipe[];
  jobId?: string;
  clarifications?: ResolutionChoice[];
  error?: string;
  retry?: boolean;
  category?: string;
  persisted?: boolean;
};

type DraftChoices = { place?: string; servings?: number; protein?: '' | 'with' | 'without'; diet?: '' | 'vegan' | 'vegetarian'; ingredients?: string; minutes?: number };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// One request joins any preparation already running for this dish.
export async function resolvePublicRecipe(q: string, choices: DraftChoices = {}, onWriting?: () => void): Promise<Resolution> {
  const asked = q.trim();
  if (asked.length < 3 || asked.length > 120) return { status: 'failed', error: 'Name the dish you want.', retry: false, category: 'validation' };
  const decision = interpretCookingRequest(asked);
  if (decision.intent === 'refuse' || decision.intent === 'contradiction') {
    return { status: 'failed', error: decision.reason || 'Cuisine will not write a recipe for that request.', retry: false, category: decision.intent };
  }
  const started = await requestJson<Resolution>(`${getApiUrl()}/api/recipes/resolve`, {
    method: 'POST',
    body: JSON.stringify({ q: asked, single: true, place: choices.place || '', servings: choices.servings || 0, protein: choices.protein || '', diet: choices.diet || '', ingredients: choices.ingredients || '', minutes: choices.minutes || 0 }),
  }, 'Could not prepare the recipe.', 20000);
  if (started.status !== 'resolving' && started.status !== 'validating') return started;
  const key = started.jobId || '';
  if (key) onWriting?.();
  for (let attempt = 0; attempt < 90 && key; attempt += 1) {
    await wait(2000);
    const job = await requestJson<Resolution>(`${getApiUrl()}/api/recipes/resolve/${encodeURIComponent(key)}`, {}, 'Could not check the recipe.', 15000);
    if (job.status !== 'resolving' && job.status !== 'validating') return job;
  }
  return { status: 'failed', error: 'The recipe is still being prepared. Open this search again in a moment.', retry: true, category: 'timeout', jobId: key };
}
