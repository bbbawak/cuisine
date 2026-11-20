import {VoiceOptions,VoiceTransport} from './voiceTypes';
export async function createVoiceTransport(options:VoiceOptions):Promise<VoiceTransport>{let stream:MediaStream|undefined;let pc:RTCPeerConnection|undefined;let audio:HTMLAudioElement|undefined;let audioContext:AudioContext|undefined;let timer:ReturnType<typeof setInterval>|undefined;let channel:RTCDataChannel|undefined;let closed=false;
 const close=()=>{if(closed)return;closed=true;options.signal.removeEventListener('abort',close);if(timer)clearInterval(timer);stream?.getTracks().forEach(track=>track.stop());channel?.close();pc?.close();if(audio){audio.pause();audio.srcObject=null;audio.remove();}void audioContext?.close().catch(()=>undefined);options.onLevel(0);};options.signal.addEventListener('abort',close,{once:true});
 try{if(!navigator.mediaDevices?.getUserMedia)throw Error('Open Cuisine on HTTPS or localhost to use the microphone.');stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});if(options.signal.aborted){stream.getTracks().forEach(t=>t.stop());throw Error('Voice connection was stopped.');}
 audioContext=new AudioContext();void audioContext.resume().catch(()=>undefined);const analyser=audioContext.createAnalyser();analyser.fftSize=256;audioContext.createMediaStreamSource(stream).connect(analyser);const samples=new Uint8Array(analyser.frequencyBinCount);timer=setInterval(()=>{analyser.getByteTimeDomainData(samples);const level=Math.sqrt(samples.reduce((sum,value)=>sum+((value-128)/128)**2,0)/samples.length);options.onLevel(Math.min(1,level*5));},100);
 pc=new RTCPeerConnection();audio=document.createElement('audio');audio.autoplay=true;pc.ontrack=event=>{if(audio&&!closed){audio.srcObject=event.streams[0] || new MediaStream([event.track]);void audio.play().catch(()=>options.onEvent({type:'playback.blocked'}));}};
 stream.getAudioTracks().forEach(track=>{track.enabled=!options.initiallyMuted;pc!.addTrack(track,stream!);});channel=pc.createDataChannel('oai-events');channel.onmessage=event=>{try{options.onEvent(JSON.parse(event.data));}catch{}};pc.onconnectionstatechange=()=>{if(closed)return;if(pc?.connectionState==='failed')options.onState('failed');if(pc?.connectionState==='closed')options.onState('disconnected');};
 const offer=await pc.createOffer();await pc.setLocalDescription(offer);const response=await fetch('https://api.openai.com/v1/realtime/calls',{method:'POST',headers:{Authorization:`Bearer ${options.token}`,'Content-Type':'application/sdp'},body:offer.sdp,signal:options.signal});if(!response.ok){const detail=await response.text().catch(()=>'');throw Object.assign(Error('The live voice connection could not be established.'),{status:response.status,detail})};await pc.setRemoteDescription({type:'answer',sdp:await response.text()});
 const events = channel;
 await new Promise<void>((resolve, reject) => {
   const finish = (error?: Error) => {
     clearTimeout(timeout);
     events.removeEventListener('open', ready);
     events.removeEventListener('close', failed);
     options.signal.removeEventListener('abort', failed);
     if (error) reject(error);
     else resolve();
   };
   const ready = () => finish();
   const failed = () => finish(Error('Live voice did not finish connecting.'));
   const timeout = setTimeout(failed, 8000);
   events.addEventListener('open', ready);
   events.addEventListener('close', failed);
   options.signal.addEventListener('abort', failed, { once: true });
   if (options.signal.aborted || events.readyState === 'closed') failed();
   else if (events.readyState === 'open') ready();
 });
 events.onclose = () => { if (!closed) options.onState('disconnected'); };
 options.onState('connected');
 return {close,resumeAudio:async()=>{if(audio?.srcObject)await audio.play();void audioContext?.resume().catch(()=>undefined);},mute:muted=>{stream?.getAudioTracks().forEach(track=>track.enabled=!muted);if(muted&&channel?.readyState==='open')channel.send(JSON.stringify({type:'input_audio_buffer.clear'}));},send:event=>{if(channel?.readyState==='open')channel.send(JSON.stringify(event));}};
 }catch(error){close();throw error;}}
