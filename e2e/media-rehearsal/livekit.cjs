const assert=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path'),{createServer}=require('node:http'),{spawn}=require('node:child_process');
const {chromium,root,launch,args,fixtureDir,cleanup,screenshot}=require('./common.cjs');
const base=root;
const {randomBytes}=require('node:crypto');const key='test-local-cert-'+randomBytes(8).toString('hex'),secret=randomBytes(32).toString('hex');
const config='port: 17880\nbind_addresses: ["127.0.0.1"]\nrtc:\n  node_ip: 127.0.0.1\n  tcp_port: 17881\n  udp_port: 17882\n  use_external_ip: false\nkeys:\n  '+key+': '+secret+'\n';
fs.writeFileSync(p.join(fixtureDir,'livekit-local.yaml'),config,{mode:0o600});
// The runner must explicitly supply a trusted, installed LiveKit executable.
assert.ok(process.env.CHLOE_LIVEKIT_SERVER, 'Set CHLOE_LIVEKIT_SERVER to a trusted local binary');
const lk=spawn(process.env.CHLOE_LIVEKIT_SERVER || 'livekit-server',['--config',p.join(fixtureDir,'livekit-local.yaml')],{stdio:['ignore',fs.openSync(p.join(fixtureDir,'livekit-local.log'),'w'),fs.openSync(p.join(fixtureDir,'livekit-local.err'),'w')],env:{PATH:process.env.PATH,HOME:fixtureDir}});
lk.on('error',()=>{console.error('Unable to start the trusted local LiveKit server');process.exitCode=1;});
const server=createServer((req,res)=>{if(req.url==='/sdk.js'){res.setHeader('Content-Type','application/javascript');return fs.createReadStream(base+'/node_modules/livekit-client/dist/livekit-client.umd.js').pipe(res)}res.setHeader('Content-Type','text/html');res.end('<html><script src="/sdk.js"></script><body></body></html>')});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const studio=await import(base+'/backend/studio.js'),{createLiveMedia}=await import(base+'/backend/live-media.js');
 const store=studio.createStudio(),session=studio.createSession(store,{hostId:'host',hostName:'Host synthetic',title:'Test only',recipeId:'miso',adult:true,conduct:true,visibility:'public',goLive:true});
 const media=createLiveMedia({store,env:{LIVEKIT_URL:'ws://127.0.0.1:17880',LIVEKIT_API_KEY:key,LIVEKIT_API_SECRET:secret}});
 let health;for(let i=0;i<25;i++){health=await media.health(true);if(lk.exitCode!==null || lk.signalCode!==null)throw Error('Local LiveKit failed to start; verify loopback ports are free');if(health.status==='ready')break;await delay(200)}assert.equal(health.status,'ready');
 studio.joinSession(store,session.code,{personId:'guest',name:'Guest synthetic',adult:true,conduct:true});
 assert.throws(()=>studio.joinStage(store,session.code,'guest'),/Ask the host/);
 const h=await media.grant(session.code,{personId:'host',name:'Host synthetic'}),g=await media.grant(session.code,{personId:'guest',name:'Guest synthetic'});assert.equal(g.publish,false);assert.equal(h.publish,true);
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await launch();
 try{
 const host=await browser.newPage({viewport:{width:390,height:844}}),guest=await browser.newPage({viewport:{width:390,height:844}});
 const start=async(page,grant)=>{await page.route('**/*',r=>new URL(r.request().url()).origin!==origin?r.abort():r.continue());await page.addInitScript(()=>{const Real=RTCPeerConnection;window.RTCPeerConnection=class extends Real {constructor(config){super({...config,iceServers:[]})}}});await page.goto(origin);await page.evaluate(async grant=>{const LK=window.LivekitClient;window.room=new LK.Room({adaptiveStream:false,dynacast:false});window.remote={};window.room.on(LK.RoomEvent.TrackSubscribed,(track,publication,participant)=>{window.remote[track.kind]=track;const el=track.attach();el.autoplay=true;document.body.append(el)});await window.room.connect(grant.url,grant.token);},grant)};
 await start(host,h);await start(guest,g);
 await host.evaluate(async()=>{await window.room.localParticipant.setCameraEnabled(true);await window.room.localParticipant.setMicrophoneEnabled(true)});
 await guest.waitForFunction(()=>document.querySelector('video')?.videoWidth>0 && window.remote.audio,null,{timeout:25000});
 const proof=await guest.evaluate(async()=>{const v=document.querySelector('video'),ctx=new AudioContext(),src=ctx.createMediaStreamSource(new MediaStream([window.remote.audio.mediaStreamTrack])),an=ctx.createAnalyser();src.connect(an);await ctx.resume();const a=new Float32Array(an.fftSize);let rms=0;for(let i=0;i<20;i++){an.getFloatTimeDomainData(a);rms=Math.max(rms,Math.sqrt(a.reduce((s,x)=>s+x*x,0)/a.length));await new Promise(r=>setTimeout(r,100));}await ctx.close();return {width:v.videoWidth,height:v.videoHeight,frames:v.getVideoPlaybackQuality().totalVideoFrames,rms};});assert.ok(proof.width>0&&proof.frames>0&&proof.rms>0.001);await screenshot(guest,'livekit-decoded.png');console.log('PASS app authority token + real LiveKit local relay decoded video and audio',JSON.stringify(proof));
 studio.requestStage(store,session.code,'guest');studio.reviewStage(store,session.code,'host','guest','approve');studio.joinStage(store,session.code,'guest');assert.equal((await media.reconcile(session.code)).ok,true);assert.equal((await media.grant(session.code,{personId:'guest',name:'Guest synthetic'})).publish,true);
 studio.blockPerson(store,session.code,'host','Guest synthetic');assert.equal((await media.reconcile(session.code)).ok,true);await guest.waitForFunction(()=>window.room.state==='disconnected',null,{timeout:15000});await assert.rejects(()=>media.grant(session.code,{personId:'guest',name:'Guest synthetic'}));console.log('PASS approved stage authority, blocked user disconnected and token denied');
 studio.endSession(store,session.code,'host');assert.equal((await media.reconcile(session.code)).ok,true);await host.waitForFunction(()=>window.room.state==='disconnected',null,{timeout:15000}); console.log('PASS host end closes real local room');
 }finally{await browser.close();media.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(()=>{server.closeAllConnections();server.close();lk.kill('SIGTERM');cleanup()});
