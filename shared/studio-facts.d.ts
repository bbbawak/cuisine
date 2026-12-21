export function wantsStudioRecording(text: string): boolean;
export function recordingCommand(text: string): 'pause' | 'continue' | 'mark' | 'plate' | 'retake' | null;
export function spokenLabels(captions: {text:string;start:number;end:number}[]): {kind:string;text:string;start:number;end:number;source:string;confirmed:boolean}[];
export function labelReview<T extends {confirmed?:boolean}>(labels:T[]): {label:T;index:number}[];
export function studioDraft(input:any): any;

export function timelineSeconds(clips?: any[]): number;
export function fitTimedLines<T extends {start?: number; end?: number}>(lines: T[], seconds: number, minimum?: number): T[];
