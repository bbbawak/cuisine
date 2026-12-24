export function createCommerceProvider(request:<T>(url:string,init?:RequestInit,fallback?:string,timeoutMs?:number)=>Promise<T>,base?:string):unknown;
export function createCommerceState(args:Record<string,unknown>):unknown;
export function commerceTurn(state:unknown,action:unknown,args:Record<string,unknown>):Promise<unknown>;
export function commercePersistenceSnapshot(state:unknown):unknown;
