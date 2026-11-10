export const slideshowCategories: string[];
export function slideMatches(recipe: {cuisine?: string; ingredients?: {name: string}[]}, category: string): boolean;
export function nextSlide(index: number, length: number, direction?: number): number;
export function featuredCategories(recipes: {cuisine?: string; regions?: string[]; ingredients?: {name: string}[]}[]): string[];
