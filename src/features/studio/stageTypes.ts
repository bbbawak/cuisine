export type StageState={status:'connecting'|'connected'|'reconnecting'|'disconnected'|'error';mic:boolean;camera:boolean;message?:string};
export type StageProps={token:string;url:string;mic?:boolean;camera?:boolean;onStateChange?:(state:StageState)=>void};
