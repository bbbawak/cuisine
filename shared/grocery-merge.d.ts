export type GroceryRow = { id: string; name: string; amount: string; done: boolean; source?: 'plan'; [key: string]: unknown };
export type GroceryAddition = { name: string; amount: number | null; unit: string; id?: string; recipeRefs?: {id:string;title?:string}[] };
export function readAmount(text: string): { amount: number | null; unit: string; text: string };
export function mergeGroceries<T extends GroceryRow>(current: T[], additions: GroceryAddition[], options?: {ensure?:boolean}): { items: T[]; added: string[]; increased: string[]; unchanged: string[]; referencesChanged:boolean };
