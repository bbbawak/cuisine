export type StagingClipCapability = { maxBytes:number;contentTypes:string[];ticketLifetimeMs:number };
export type StagingClipJob = { id:string;status:string;playbackPath?:string };
export function parseStagingClipCapability(value:unknown):StagingClipCapability|null;
export function stagingClipUploadUrl(value:unknown,id:unknown,type:unknown):string|null;
export function createStagingClipClient(options:{appOrigin:string;getToken:(url:string)=>Promise<string>;fetcher?:typeof fetch;now?:()=>number;delayFor?:(ms:number,signal?:AbortSignal)=>Promise<void>}):{
  capability(signal?:AbortSignal):Promise<StagingClipCapability|null>;
  upload(file:Blob,limits:StagingClipCapability,signal?:AbortSignal,onTicket?:(id:string)=>void):Promise<StagingClipJob>;
  poll(id:string,signal?:AbortSignal,onStatus?:(job:StagingClipJob)=>void):Promise<StagingClipJob>;
  preview(job:StagingClipJob,signal?:AbortSignal):Promise<Blob>;
  archive(id:string,signal?:AbortSignal):Promise<StagingClipJob>;
};
