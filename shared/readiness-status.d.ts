export function readinessOf(review:{ready:boolean;missing:{name:string}[];unknown:{name:string}[]}):{state:'ready'|'check'|'missing';label:string;detail:string};
