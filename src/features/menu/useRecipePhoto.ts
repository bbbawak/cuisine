import { recipePhotoWithheld } from '../../../shared/dish-photo-fit';
import { useEffect, useState } from 'react';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

type Photo = { image: string; imageLabel?: string; imageSource?: string };
type Pictured = { id: string; image?: string; imageLabel?: string; imageSource?: string; privacy?: string; source?: string };

const made = new Map<string, Photo>();
const asked = new Set<string>();
let unavailable = false;

// A published recipe with no picture asks the server for a Commons photograph once.
// Keep this short: the recipe stays readable while the lookup runs, and a long wait felt like a hang.
const PHOTO_WAIT_MS = 9000;

export function useRecipePhoto<T extends Pictured>(recipe: T | null | undefined): { recipe: T | null | undefined; pending: boolean } {
  const id = recipe?.id || '';
  const withheld = recipePhotoWithheld(id, recipe?.image);
  const eligible = Boolean(!withheld && recipe && id && !recipe.image && recipe.privacy !== 'private' && recipe.privacy !== 'followers' && recipe.source !== 'historical');
  const [photo, setPhoto] = useState<Photo | null>(id ? made.get(id) || null : null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    setPhoto(id ? made.get(id) || null : null);
    if (!eligible || unavailable || asked.has(id) || made.has(id)) return undefined;
    asked.add(id);
    let live = true;
    setPending(true);
    requestJson<Photo & { queued?: boolean }>(`${getApiUrl()}/api/recipes/${encodeURIComponent(id)}/photo`, { method: 'POST', body: '{}' }, 'Could not make a picture.', PHOTO_WAIT_MS)
      .then((body) => {
        if (body?.image) {
          made.set(id, body);
          if (live) setPhoto(body);
          return;
        }
        // Empty result: allow another open later (Commons may gain a match, or a reviewed plate may publish).
        asked.delete(id);
      })
      .catch((error) => {
        // Only stop asking for the rest of the visit when photo storage itself is offline.
        if ((error as { status?: number }).status === 503) unavailable = true;
        asked.delete(id);
      })
      .finally(() => { if (live) setPending(false); });
    return () => { live = false; };
  }, [id, eligible]);
  if (withheld && recipe) return { recipe: { ...recipe, image: '', imageLabel: '', imageSource: '', imageCredit: '', imageStatus: '', imageLevel: undefined }, pending: false };
  if (!recipe || !photo || recipe.image) return { recipe, pending: pending && !recipe?.image };
  return { recipe: { ...recipe, image: photo.image, imageLabel: photo.imageLabel, imageSource: photo.imageSource || 'photograph' }, pending: false };
}
