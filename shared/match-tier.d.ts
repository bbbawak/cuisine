export type MatchTier = 'exact' | 'related' | 'broader';
export function askedWords(query: string): string[];
export function matchTier(recipe: { title?: string; aliases?: string[]; ingredients?: { name: string }[]; tags?: string[]; cuisine?: string; description?: string }, query: string): MatchTier;
export const TIER_LABELS: Record<MatchTier, { title: string; note: string }>;
export function groupByTier<T extends { title?: string; aliases?: string[]; ingredients?: { name: string }[]; tags?: string[]; cuisine?: string; description?: string }>(recipes: T[], query: string): { tier: '' | MatchTier; recipes: T[]; title?: string; note?: string }[];
