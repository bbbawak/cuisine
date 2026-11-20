import type { Recipe } from '@/lib/chefApi';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

export type HomeCard = {
  id: string; title: string; origin: string; minutes: number; hook: string;
  image: string; imageSource: string; imageLabel: string; imageCredit: string; imageLevel?: number; aiAssisted: boolean; meal: string;
};
export type HomeShelf = { id: string; kicker: string; title: string; note: string; total: number; unit: string; href: string; params?: Record<string, string | number>; items: HomeCard[] };
export type HomeWorld = { code: string; name: string; region: string; recipes: number; dishes: number; examples: string[]; image: HomeCard; href: string };
export type HomeCelebration = { id: string; title: string; total: number; when: string; days: number | null; card: HomeCard };
export type HomeSeason = { id: string; title: string; total: number };
export type HomeClip = { id: string; title: string; author: string; username: string; poster: string; recipeId: string };
export type HomeFeed = {
  version: number; generatedAt: string; dayPart: 'breakfast' | 'lunch' | 'dinner';
  totals: { recipes: number; recipeCountries: number; dishes: number; countries: number };
  hero: HomeCard[];
  shelves: HomeShelf[];
  season: (HomeShelf & { kicker: string }) | null;
  celebrations?: HomeCelebration[];
  seasons?: HomeSeason[];
  world: HomeWorld[];
  kitchens: { clips: HomeClip[]; recipes: { total: number; items: HomeCard[] } };
  cook: HomeCard | null;
};

// A card is shown with the same photograph component as every recipe, so its picture carries the same label.
export function cardRecipe(card: HomeCard): Recipe {
  return { id: card.id, title: card.title, cuisine: card.origin, image: card.image, imageSource: card.imageSource, imageLabel: card.imageLabel, imageCredit: card.imageCredit, imageLevel: card.imageLevel, minutes: card.minutes } as unknown as Recipe;
}

export const dishPath = (card: { id: string }) => `/home/recipe/${card.id}`;

// The front page only changes with the part of the day, so every visitor in the same part asks for the same address
// and the host can answer it from memory instead of building the page again.
const partHour = (hour: number) => (hour >= 4 && hour < 11 ? 8 : hour >= 11 && hour < 14 ? 13 : 19);
const dayPartForHour = (hour: number): HomeFeed['dayPart'] => (hour >= 4 && hour < 11 ? 'breakfast' : hour >= 11 && hour < 14 ? 'lunch' : 'dinner');
// Bump when shelf semantics change (e.g. dinner no longer counts fritters) so a stale local snapshot cannot outlive the API.
const REMEMBERED = 'cuisine.home.feed.v4';
const REMEMBER_FOR = 24 * 60 * 60 * 1000;
const storage = () => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };

// The last front page this browser loaded, so a returning visitor sees food at once while the new one loads.
export function rememberedHomeFeed(): HomeFeed | null {
  try {
    const raw = storage()?.getItem(REMEMBERED);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { at: number; feed: HomeFeed };
    if (!saved?.feed || saved.feed.version !== 1 || Date.now() - saved.at >= REMEMBER_FOR) return null;
    // Never flash yesterday's "Lunch, made easy" after the day has moved into dinner.
    if (saved.feed.dayPart !== dayPartForHour(new Date().getHours())) return null;
    return saved.feed;
  } catch { return null; }
}

export async function loadHomeFeed(country = ''): Promise<HomeFeed> {
  const params = new URLSearchParams({ hour: String(partHour(new Date().getHours())) });
  if (country) params.set('country', country);
  const path = `/api/home/feed?${params.toString()}`;
  // The page started this request before the app code arrived. It is used once, and only for the same address on the same host.
  const early = typeof window !== 'undefined' ? (window as unknown as { __homeFeed?: { url: string; promise: Promise<HomeFeed> } }) : null;
  const started = early?.__homeFeed;
  if (early) delete early.__homeFeed;
  let feed: HomeFeed | null = null;
  if (started && started.url === path && getApiUrl() === window.location.origin) feed = await started.promise.catch(() => null);
  if (!feed || feed.version !== 1) feed = await requestJson<HomeFeed>(`${getApiUrl()}${path}`, {}, 'The front page could not load.', 20000);
  try { storage()?.setItem(REMEMBERED, JSON.stringify({ at: Date.now(), feed })); } catch { /* storage is full or off */ }
  return feed;
}

// What a cook sees on a card: the time only when it is written, the origin only when it is known.
export function cardLine(card: HomeCard) {
  return [card.origin, card.minutes ? `${card.minutes} min` : ''].filter(Boolean).join(' · ');
}

export async function loadSurprise(exclude: string[] = []): Promise<HomeCard> {
  const params = new URLSearchParams(exclude.length ? { exclude: exclude.slice(0, 40).join(',') } : {});
  const body = await requestJson<{ dish: HomeCard }>(`${getApiUrl()}/api/home/surprise?${params.toString()}`, {}, 'No dish to suggest right now.', 12000);
  return body.dish;
}
