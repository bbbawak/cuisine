type Action={type:string;[key:string]:unknown};
export type CommerceOutcome={status:string;message:string;[key:string]:unknown};
export type CommerceChoice={id:string;name:string;priceCents:number};
export type CommerceItem={id:string;name:string;priceCents:number;requiresOptions:boolean;groups?:Array<{id:string;name:string;min:number;max:number;choices:CommerceChoice[]}>};
export type CommerceLine={lineId:string;name:string;quantity:number;unit:string;selection:({quantity:number;optionIds:string[]}&CommerceItem)|null;candidates:CommerceItem[]};
export type CommerceQuote={quoteId:string;revision:number;totalCents:number;combinedTotalCents:number|null;expiresAt:string;budgetStatus:string;deadlineStatus:string;fulfillment:string;etaMinutes:number|null};
export type CommerceState={zipCode:string|null;fulfillment:'delivery'|'pickup';kind:'grocery'|'restaurant';query:string;lines:CommerceLine[];stores:Array<{id:string;name:string}>;storeId:string|null;budgetCents:number|null;deadline:string|null;deadlinePending?:boolean;revision:number};
export type CommerceView={actorId:string|null;state:CommerceState|null;quote:CommerceQuote|null;previous:{quote:CommerceQuote;lines:CommerceLine[]}|null;approval:{quoteId:string;revision:number}|null;busy:boolean;outcome:CommerceOutcome|null};
export function createCommerceSession(args:{providerFor:(actorId:string,isCurrent:()=>boolean)=>unknown;now?:()=>number}):{activate:(id:string|null,initial?:Record<string,unknown>)=>void;dispatch:(action:Action,actorId:string)=>Promise<CommerceOutcome>;utterance:(text:string,actorId:string)=>Promise<CommerceOutcome|null>;view:()=>CommerceView;subscribe:(fn:()=>void)=>(()=>void)};
