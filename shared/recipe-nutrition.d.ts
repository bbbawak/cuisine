import type {Recipe,Nutrition} from '../src/lib/chefApi';
export function recipeNutrition(recipe:Recipe|undefined,servings?:number):{available:false;missing:string[]}|{available:true;missing:string[];servings:number;totals:Nutrition;perServing:Nutrition};
export function nutritionFloor(recipe:Recipe|undefined):{protein:number;carbs:number;counted:number;total:number;servings:number}|null;
export function proteinFloor(recipe:Recipe|undefined):{protein:number;counted:number;servings:number}|null;
