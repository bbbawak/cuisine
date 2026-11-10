export function countryOf(cuisine?: string | null): string;
export function spreadCuisines<T extends { cuisine?: string | null }>(recipes: T[]): T[];

export function namedCountry(value:unknown): string;
