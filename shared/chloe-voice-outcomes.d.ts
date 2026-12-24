export type HostingState = { guests?: number|null; ambiguousCount?: number|null; day?: string; time?: string; budget?: number; minutes?: number; avoid?: string[]; diet?: string; stores?: string[]; zip?: string; useSavedZip?: boolean; };
export type HostingIntent = {kind:'menu';state:HostingState & {minutes:number}} | {kind:'clarify-count'|'clarify-time'|'count'|'invite';state:HostingState;line:string};
export function hostingIntent(message:string, previous?:HostingState|null):HostingIntent|null;
export function hostingRecipeMatches<T>(state:HostingState,records?:T[]):T[];
export function voiceCatalogMatches<T>(ask:{id?:string},records?:T[]):T[];
export function kitchenProactiveSuggestion(input:{enabled?:boolean;inventory?:Array<{id:string;name:string;amount?:string;location?:string;uncertain?:boolean;expires?:string}>;meals?:Array<{title:string;date:string;meal:string;recipe_id?:string}>;outcomes?:Array<{status:string;at:number;title:string}>;now?:Date}):{key:string;line:string;request:string;label:string}|null;
