export function askedWords(query: string, dishName: string): string[];
export function dishRecipePlan<T extends { id?: string; title?: string; name?: string }>(input: {
  dishName: string;
  recipes?: T[];
  query?: string;
}): { action: 'show' | 'prepare'; matches: T[]; others: T[]; prepare: string };
