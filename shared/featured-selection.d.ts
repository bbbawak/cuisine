export const featuredSelection: {title:string; collection:string; recipeId:string; status:string; blocker:string}[];
export function eligibleFeatured<T extends {id:string;imageSource?:string;imageCredit?:string;ingredients?:unknown[];steps?:unknown[];servings?:number;minutes?:number}>(recipes:T[]):T[];
