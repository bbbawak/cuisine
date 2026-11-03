import {AudioSession} from '@livekit/react-native';
let users=0;let transition:Promise<void>=Promise.resolve();
export async function acquireNativeAudio(){users++;if(users===1)transition=transition.catch(()=>{}).then(()=>AudioSession.startAudioSession());try{await transition;}catch(error){users=Math.max(0,users-1);throw error;}let released=false;return()=>{if(released)return;released=true;users=Math.max(0,users-1);if(!users)transition=transition.catch(()=>{}).then(()=>AudioSession.stopAudioSession());};}
