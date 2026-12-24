export function commerceVoiceIntent(utterance:string,state:unknown):null|{kind:'clarify';message:string}|{kind:'actions';actions:Array<Record<string,unknown>>;message?:string};
