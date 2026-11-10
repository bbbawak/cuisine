export function completeSeedMetadata<T>(recipe:T):T;
export function auditRecipe(recipe:any): {id:string;complete:boolean;missing:string[];review:string[];unknownQuantities:string[];classificationValid:boolean;classification:any;culinarySources:string[];sourceReview:string;imagePresent:boolean;destination:string};
export function auditCatalog(recipes:any[]):{totals:Record<string,number>;duplicateIds:string[];exactDuplicates:string[][];recipes:ReturnType<typeof auditRecipe>[]};
