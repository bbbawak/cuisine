export type RecipeReference = {id:string;title?:string};
export function recipeHref(id:unknown):string;
export function recipeReferences(values?:RecipeReference[]):{id:string;title:string}[];
