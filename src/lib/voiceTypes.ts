export type VoiceTransport={mute:(muted:boolean)=>void;send:(event:unknown)=>void;resumeAudio?:()=>Promise<void>;close:()=>void};
export type VoiceOptions={token:string|(() => Promise<string>);initiallyMuted?:boolean;onEvent:(event:any)=>void;onLevel:(level:number)=>void;onState:(state:'connected'|'disconnected'|'failed')=>void;signal:AbortSignal};
