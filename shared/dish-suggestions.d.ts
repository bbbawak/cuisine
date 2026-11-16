type Hit = { id: string; kind?: string; dishId?: string; countryCodes?: string[]; recipeId?: string };
export function dishSuggestionRows<T extends Hit>(data: { results: T[]; regional: T[]; related: T[] } | null, limit?: number): T[];
export function allDishesHref(query: string): string;
export function viewAllDishesLabel(total: number | undefined): string;
export function dishDestination(hit: Hit, query?: string): string;

export function unstoredDishSuggestion(query: string, data: import('../src/lib/dishSearch').DishSearch | null, loading?: boolean): import('../src/lib/dishSearch').DishHit | null;

export function submittedDishHit(query:string,data:import('../src/lib/dishSearch').DishSearch|null,rows:import('../src/lib/dishSearch').DishHit[]):import('../src/lib/dishSearch').DishHit|null;

export function dishSearchCountry(query: string): string;
