import {createServer} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {runConfiguredDurableReelOnce} from './durable-reel-runtime.js';

export function createReelProcessorServer({token,run=()=>runConfiguredDurableReelOnce({explicit:true,isolatedContainer:true})}={}){
 if(!/^[A-Za-z0-9_-]{43,128}$/.test(token||''))throw Error('Configure a strong dedicated processor token.');
 const expected=Buffer.from('Bearer '+token);
 let active=false;
 const send=(res,status,body)=>{
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(JSON.stringify(body));
 };
 // Vercel's container proxy adds signed routing and deployment headers. Keep a
 // finite limit above Node's 16 KiB default without logging incoming headers.
 const server=createServer({maxHeaderSize:64*1024},async(req,res)=>{
  if(req.method==='GET'&&req.url==='/healthz')return send(res,200,{ok:true});
  if(req.url!=='/internal/reels/process'||req.method!=='POST')return send(res,404,{error:'Not found'});
  const supplied=Buffer.from(req.headers.authorization||'');
  if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return send(res,401,{error:'Unauthorized'});
  if(req.headers['transfer-encoding']||!['0',undefined].includes(req.headers['content-length']))return send(res,400,{error:'No request body accepted'});
  if(active)return send(res,202,{status:'busy'});
  active=true;
  try{
   const result=await run(),status=result?.status;
   if(!['idle','ready','queued','failed','lease-lost'].includes(status))return send(res,503,{status:'unavailable'});
   return send(res,200,{status});
  }catch{return send(res,503,{status:'unavailable'});}
  finally{active=false;}
 });
 server.headersTimeout=10000;server.requestTimeout=15000;server.keepAliveTimeout=5000;server.maxHeadersCount=96;server.maxConnections=12;
 return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const port=Number(process.env.PORT||10000);
 if(!Number.isInteger(port)||port<1||port>65535||(process.env.VERCEL&&(process.env.CUISINE_REEL_PROCESSOR_CONTAINER!=='1'||process.env.DATABASE_URL||process.env.CUISINE_DURABLE_REEL_APP_DATABASE_URL)))throw Error('Invalid dedicated worker host.');
 const server=createReelProcessorServer({token:process.env.CUISINE_REEL_PROCESSOR_TOKEN});
 server.listen(port,'0.0.0.0',()=>console.log('Reel processor listening.'));
 process.on('SIGTERM',()=>server.close());
}
