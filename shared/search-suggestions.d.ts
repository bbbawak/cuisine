import type {Recipe} from '../src/lib/chefApi';
export type SearchSuggestion={id:string;label:string;kind:string;aliases:string[];recipeId:string;available:boolean;score:number;cuisines:string[]};
export const DISH_VOCABULARY:{name:string;aliases:string[];related:string[]}[];
export function normalizeSearch(value:unknown):string;
export function searchSuggestions(query:string,recipes?:Recipe[],limit?:number,max?:number):SearchSuggestion[];
export function relatedSearchNames(query:string):string[];
