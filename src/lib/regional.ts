import { requestJson } from '@/lib/http';
import { apiOriginFallbacks } from '../../shared/search-access';
import { getApiUrl } from '@/utils/api';

export type RegionalSource = { url: string; title: string; publisher: string; retrievedAt: string };
export type RegionalVersion = {
  id: string; state: 'recipe-sourced' | 'recipe-unchecked' | 'sourced'; title: string; place: string; code: string; summary: string;
  recipeId: string; minutes: number; image: string; imageLabel: string; imageSource: string; sources: RegionalSource[]; localNames: string[]; aiAssisted: boolean;
};
export type RegionalView = {
  family: { key: string; name: string; base: string };
  versions: RegionalVersion[];
  heldBack: number;
  place: { code: string; name: string } | null;
  discovery: { state: 'idle' | 'running' | 'complete' | 'partial' | 'error' | 'unavailable' | 'limited'; message?: string; checkedAt?: string; checked?: boolean; rejected?: number; unverified?: { place: string; reason: string }[]; retryable?: boolean; note?: string };
};

// Stored versions come back at once. While a live search runs, the page asks again until it stops.
export async function fetchRegional(params: Record<string, string>, retry = false, signal?: AbortSignal): Promise<RegionalView | null> {
  const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value));
  if (retry) query.set('retry', '1');
  const pageHost = typeof window !== 'undefined' ? window.location.hostname : '';
  for (const origin of apiOriginFallbacks(pageHost, getApiUrl())) {
    try {
      const body = await requestJson<{ regional: RegionalView | null }>(`${origin}/api/catalog/regional?${query}`, { signal }, 'Could not load regional versions.', 20000);
      return body.regional;
    } catch (error) { if (signal?.aborted) throw error; }
  }
  throw new Error('Regional versions could not be loaded.');
}
