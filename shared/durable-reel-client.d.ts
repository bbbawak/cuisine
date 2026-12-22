export type DurableUploadTicket={id:string;uploadUrl:string;completionDeadline:string};
export type DurablePublication={id:string;status:'pending'|'approved'|'rejected'};
export type DurableReelState='reserved'|'queued'|'processing'|'ready'|'failed'|'canceled'|'expired';
export function verifyDurableUploadTicket(ticket:DurableUploadTicket,type:string,now?:number):string;
export function createDurableReelClient(options:{api:(path:string,init?:RequestInit)=>Promise<any>;fetcher?:typeof fetch;delay?:(ms:number)=>Promise<any>;now?:()=>number}):{
 capability():Promise<boolean>;
 upload(file:Blob,options?:{onReserved?:(id:string)=>void|Promise<void>;onProgress?:(message:string)=>void}):Promise<string>;
 status(id:string):Promise<DurableReelState>;
 waitReady(id:string,options?:{onProgress?:(message:string)=>void;attempts?:number}):Promise<{id:string;state:'ready';previewPath:string}>;
 publish(id:string,metadata:unknown,rightsConfirmed:boolean,publicVisibilityConfirmed:boolean):Promise<DurablePublication>;
 publicationStatus(id:string):Promise<{id:string;status:'pending'|'approved'|'rejected'|'withdrawn'}>;
 report(id:string):Promise<{id:string;status:'reported'}>;
 withdraw(id:string):Promise<{id:string;status:'withdrawn'}>;
 list():Promise<any[]>;
};
