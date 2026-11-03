import type { PantryItem } from '../src/lib/kitchen';
export function ingredientInput(text:string,previous?:PantryItem[],details?:{amount?:string;unit?:string}):PantryItem[];
