// Keep the prepared JPEG below the Pantry OCR server's 5,500,000-character limit.
export const PANTRY_PHOTO_MAX_BYTES = 4_000_000;
const MIN_BYTES = 8_000;

export async function readNativePantryPhoto({ camera, kind, pickPhoto, readGroceries, isCurrent }) {
  const chosen = await pickPhoto(PANTRY_PHOTO_MAX_BYTES, { camera });
  if (!isCurrent() || !chosen) return { status: 'cancelled' };
  if ('error' in chosen) return { status: 'error', message: chosen.error };

  const prefix = 'data:image/jpeg;base64,';
  const data = chosen.image.startsWith(prefix) ? chosen.image.slice(prefix.length) : '';
  const padding = data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0;
  const bytes = data.length * 3 / 4 - padding;
  if (data.length > 5_499_977 || bytes > PANTRY_PHOTO_MAX_BYTES) {
    return { status: 'error', message: 'That photo is too large. Try a smaller photo.' };
  }
  if (!data || data.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data) || bytes < MIN_BYTES) {
    return { status: 'error', message: 'That photo could not be read. Try a clearer photo or type the items.' };
  }
  const result = await readGroceries(chosen.image, kind);
  return isCurrent() ? { status: 'review', result } : { status: 'cancelled' };
}
