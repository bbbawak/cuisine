import type { Recipe } from '@/lib/chefApi';
import { requestJson } from '@/lib/http';
import { getApiUrl } from '@/utils/api';

export type HomeCard = {
  id: string; title: string; origin: string; minutes: number; hook: string;
  image: string; imageSource: string; imageLabel: string; imageCredit: string; aiAssisted: boolean; meal: string;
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
  return { id: card.id, title: card.title, cuisine: card.origin, image: card.image, imageSource: card.imageSource, imageLabel: card.imageLabel, imageCredit: card.imageCredit, minutes: card.minutes } as unknown as Recipe;
}

export const dishPath = (card: { id: string }) => `/home/recipe/${card.id}`;

export async function loadHomeFeed(country = ''): Promise<HomeFeed> {
  const params = new URLSearchParams({ hour: String(new Date().getHours()) });
  if (country) params.set('country', country);
  return requestJson<HomeFeed>(`${getApiUrl()}/api/home/feed?${params.toString()}`, {}, 'The front page could not load.', 20000);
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
