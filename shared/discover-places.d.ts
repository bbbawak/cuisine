export function loadDiscoverPlaces<T extends { image?: string; ingredients?: readonly unknown[] }>(
  places: readonly { cuisine: string }[],
  loadRegion: (cuisine: string) => Promise<T[]>,
  loadWrittenRegion?: (cuisine: string) => T[],
): Promise<{ cuisine: string; recipes: T[]; unavailable: boolean }[]>;

export function shouldShowDiscoverPlaces(params?: {
  places?: string; clips?: string; preferences?: string; start?: string;
}): boolean;

export function discoverFeedFormat(params?: {
  clips?: string; preferences?: string; start?: string;
}): 'mixed' | 'public-reels';

export function isPublicCookingReel(item: {
  post?: { video?: { url?: string } | null; audience?: string; isPrivate?: boolean } | null;
} | null | undefined): boolean;

export function discoverBrowseLabel(width: number): 'Cuisines' | 'Browse cuisines';
