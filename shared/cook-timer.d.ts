export type CookTimer = {step:number;remaining:number;endsAt:number|null};
export function timerSeconds(timer:CookTimer|null,now?:number):number|null;
export function pauseTimer(timer:CookTimer|null,now?:number):CookTimer|null;
export function resumeTimer(timer:CookTimer|null,now?:number):CookTimer|null;
export function extendTimer(timer:CookTimer|null,seconds:number,now?:number):CookTimer|null;
