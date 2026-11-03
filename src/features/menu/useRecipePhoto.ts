import { useEffect, useState } from 'react';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

type Photo = { image: string; imageLabel?: string; imageSource?: string };
type Pictured = { id: string; image?: string; imageLabel?: string; imageSource?: string; privacy?: string; source?: string };

const made = new Map<string, Photo>();
const asked = new Set<string>();
let unavailable = false;

// A published recipe with no picture asks the server for one once. The server answers 503 until
// photo storage is connected, and then this stops asking for the rest of the visit.
export function useRecipePhoto<T extends Pictured>(recipe: T | null | undefined): { recipe: T | null | undefined; pending: boolean } {
  const id = recipe?.id || '';
  const eligible = Boolean(recipe && id && !recipe.image && recipe.privacy !== 'private' && recipe.privacy !== 'followers' && recipe.source !== 'historical');
  const [photo, setPhoto] = useState<Photo | null>(id ? made.get(id) || null : null);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    setPhoto(id ? made.get(id) || null : null);
    if (!eligible || unavailable || asked.has(id) || made.has(id)) return undefined;
    asked.add(id);
    let live = true;
    setPending(true);
    requestJson<Photo>(`${getApiUrl()}/api/recipes/${encodeURIComponent(id)}/photo`, { method: 'POST', body: '{}' }, 'Could not make a picture.', 70000)
      .then((body) => { if (body?.image) { made.set(id, body); if (live) setPhoto(body); } })
      .catch((error) => { if ((error as { status?: number }).status === 503) unavailable = true; })
      .finally(() => { if (live) setPending(false); });
    return () => { live = false; };
  }, [id, eligible]);
  if (!recipe || !photo || recipe.image) return { recipe, pending: pending && !recipe?.image };
  return { recipe: { ...recipe, image: photo.image, imageLabel: photo.imageLabel, imageSource: photo.imageSource || 'generated' }, pending: false };
}
