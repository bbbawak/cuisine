export const PANTRY_PHOTO_MAX_BYTES: number;
export function readNativePantryPhoto<T>(options: {
  camera: boolean;
  kind: 'food' | 'receipt';
  pickPhoto: (maxBytes: number, options: { camera: boolean }) => Promise<{ image: string; bytes: number } | { error: string } | null>;
  readGroceries: (image: string, kind: 'food' | 'receipt') => Promise<T>;
  isCurrent: () => boolean;
}): Promise<{ status: 'cancelled' } | { status: 'error'; message: string } | { status: 'review'; result: T }>;
