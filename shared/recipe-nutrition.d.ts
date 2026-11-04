import type {Recipe,Nutrition} from '../src/lib/chefApi';
export function recipeNutrition(recipe:Recipe|undefined,servings?:number):{available:false;missing:string[]}|{available:true;missing:string[];servings:number;totals:Nutrition;perServing:Nutrition};
