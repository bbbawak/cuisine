export function recordingCommand(text: string): 'pause' | 'continue' | null;
export function spokenLabels(captions: {text:string;start:number;end:number}[]): {kind:string;text:string;start:number;end:number;source:string;confirmed:boolean}[];
export function labelReview<T extends {confirmed?:boolean}>(labels:T[]): {label:T;index:number}[];
export function studioDraft(input:any): any;
