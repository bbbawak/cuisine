import type { Recipe, PlanDay, PlanProtein } from '../src/lib/chefApi';
export function planMeals(recipes: Recipe[], input?: Record<string, unknown>): { note: string; days: PlanDay[]; bench: PlanDay[]; protein: PlanProtein | null; excluded: {title:string;reason:string}[] };

export function planOccasion(recipes:Recipe[],input?:Record<string,unknown>):{occasion:string;guests:number|null;dishes:PlanDay[];note:string;countdown:{when:string;text:string}[]};
