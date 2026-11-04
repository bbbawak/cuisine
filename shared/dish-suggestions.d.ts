type Hit = { id: string; kind?: string; dishId?: string; countryCodes?: string[]; recipeId?: string };
export function dishSuggestionRows<T extends Hit>(data: { results: T[]; regional: T[]; related: T[] } | null, limit?: number): T[];
export function allDishesHref(query: string): string;
export function dishDestination(hit: Hit): string;
