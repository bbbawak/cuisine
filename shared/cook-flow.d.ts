import type { Week, Meal } from '../src/lib/plan';
import type { PlanDay } from '../src/lib/chefApi';
export type CookPlan = { start: string; day: number; meal: Meal };
export function parseCookPlan(params?: { planStart?: string; planDay?: string; planMeal?: string }): CookPlan | undefined;
export function cookHref(recipeId: string, plan?: CookPlan, servings?:number, revision?:string): string;
export function pendingPlanMeals(week: Week, today: string): PlanDay[];
export function completedPlan(week: Week, plan: CookPlan | undefined, recipeId: string): Week | null;
export function clearMealCompletion(week:Week,day:number,meal:Meal):Week;
