export type SmoothieGuide={title:string;servings:number;minutes:number;ingredients:{name:string;amount:string;unit:string;prep:string}[];allergens:string[];steps:string[]};
export function smoothieGuide(selection:string[]):SmoothieGuide;
