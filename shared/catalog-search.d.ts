import type { Recipe } from '../src/lib/chefApi';
export type CatalogPlace = { code: string; name: string };
export type CatalogResults = {
  recipes: Recipe[]; total: number; country: CatalogPlace | null; countries: CatalogPlace[];
  dishes: { name: string; countries: string[]; shared: boolean; recipeId: string; recipe: boolean }[];
  unsupportedConstraints?: string[]; suggestions: string[]; longer?: Recipe[];
};
export function foldSearch(value: unknown): string;
export function searchCatalog(recipes: Recipe[], options?: { q?: string; country?: string; cuisine?: string; diet?: string; time?: number; difficulty?: string; meal?: string; source?: string; ingredients?: string; sort?: string }): CatalogResults;

export function parseSearchIntent<T extends { q?: string; time?: number | string; meal?: string }>(options: T): T & { q: string; time?: number | string; meal?: string; diet?: string; diets: string[]; unsupportedConstraints: string[] };
export function isSideOrSweet(title: string): boolean;
export function isMealSide(recipe: { title?: string; course?: string; tags?: string[] }, meal?: string): boolean;
export function mealsForRequest(recipes: Recipe[], query: string, meal?: string): CatalogResults & { meal: string };
export function browseCountry(query?: string, country?: string): CatalogPlace | null;
export function nearSpelling(asked: unknown, name: unknown): boolean;
export function correctQuery(query: unknown, recipes?: unknown[]): string;

export function replaceInferredFilters(current?: {meal?:string;time?:string|number;diet?:string;avoid?:string;ingredients?:string;country?:string},query?:string,pinned?:{meal?:boolean;time?:boolean}):{meal:string;time:string;diet:string;avoid:string;ingredients:string;country:string};

export function searchResultLine(query: unknown, recipes?: Recipe[], total?: number): string;
export function sameFoodGroup(token: unknown): string[];
