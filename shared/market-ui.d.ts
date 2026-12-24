export function marketSearchItems(query: string, rows?: {name:string;amount:string;done?:boolean}[]): {items:string[];error:string};
export function marketSearchPath(zip:string, items:string[], channel?:string):string;
export function marketHttpsUrl(value:unknown):string;
export function marketMoney(value:unknown):number|null;

export function marketMapsUrl(kind: 'grocery' | 'restaurant' | 'retailer', query?: string, area?: string, placeId?: string): string;
