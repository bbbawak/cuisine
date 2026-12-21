export function loadDiscoverPlaces<T extends { image?: string; ingredients?: readonly unknown[] }>(
  places: readonly { cuisine: string }[],
  loadRegion: (cuisine: string) => Promise<T[]>,
  loadWrittenRegion?: (cuisine: string) => T[],
): Promise<{ cuisine: string; recipes: T[]; unavailable: boolean }[]>;

export function shouldShowDiscoverPlaces(params?: {
  places?: string; clips?: string; preferences?: string; start?: string;
}): boolean;
