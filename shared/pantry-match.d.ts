import type { Recipe } from '../src/lib/chefApi';
export type StockRow={name:string;amount:string;unit:string;uncertain?:boolean;expires?:string};
export type PantryLine={name:string;unit:string;amount:number|null;required:number|null;state:'available'|'missing'|'unknown';estimated?:boolean;text:string};
export type PantryReview={ready:boolean;group:'ready'|'almost'|'more';label:string;missing:PantryLine[];unknown:PantryLine[];assumed:string[];matched:number;lines:PantryLine[];servings:number|null};
export type PantryOptions={servings?:number;assumeStaples?:boolean;today?:string};
export function foodKey(value:unknown):string;
export function parseQuantity(value:unknown):number;
export function pantryReadiness(recipe:Pick<Recipe,'ingredients'|'servings'>,inventory?:StockRow[],options?:PantryOptions):PantryReview;
export function journeyGroup(readiness:{ready?:boolean;missing?:{name?:string}[];unknown?:unknown[]}):'cook'|'almost'|'check'|'more';
export function rankPantryRecipes(recipes:Recipe[],inventory:StockRow[],options?:PantryOptions):{recipe:Recipe;readiness:PantryReview}[];
export function recipeForServings<T extends Pick<Recipe,'ingredients'|'servings'>>(recipe:T,servings:number):T;
export function validStockExpiry(value:unknown,today?:string):boolean;
export function pantryCheck(inventory: unknown): 'unchecked' | 'checked' | 'unset';
export function sameFood(a:unknown,b:unknown):boolean;
export function baseAmount(amount:unknown,unit:unknown,name:unknown):{family:string;value:number}|null;
export function convertAmount(amount:unknown,fromUnit:unknown,toUnit:unknown,name:unknown):number|null;

export function conversionDetails(amount:unknown,fromUnit:unknown,toUnit:unknown,name:unknown):{value:number;estimated:boolean;source:string}|null;
