// Run against an exact local web export. All network writes are simulated; no hosted accounts or media.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {createRequire}=require('node:module'),{spawnSync}=require('node:child_process'),os=require('node:os');
const repo=path.resolve(__dirname,'..');
const {chromium}=createRequire(path.join(process.env.CHLOE_SMOKE_PLAYWRIGHT_ROOT||path.join(repo,'e2e'),'package.json'))('@playwright/test');
const root=path.resolve(process.argv[2]||path.join(repo,'web-build'));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'chloe-composer-smoke-'));const file=path.join(temp,'synthetic.mp4');
const generated=spawnSync(process.env.CHLOE_SMOKE_FFMPEG||'ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','color=c=orange:s=96x96:r=15','-t','1','-threads','1','-c:v','libx264','-pix_fmt','yuv420p',file],{stdio:'ignore'});
if(generated.status!==0){fs.rmSync(temp,{recursive:true,force:true});throw Error('Install FFmpeg before the smoke test.');}
const video=fs.readFileSync(file);
const id='10000000-0000-4000-8000-000000000001',listing='20000000-0000-4000-8000-000000000002';
const signed='https://ebvxalfksspuclrfstmh.supabase.co/storage/v1/object/upload/sign/chloe-reels-staging-fixture1/raw/'+id+'.mp4?token=fixture';
(async()=>{
 const server=http.createServer((req,res)=>{
   const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   let file=path.join(root,pathname);if(!file.startsWith(root)||!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(root,'index.html');
   const ext=path.extname(file),types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.png':'image/png','.woff2':'font/woff2','.ttf':'font/ttf','.jpg':'image/jpeg','.webp':'image/webp'};
   res.setHeader('Content-Type',types[ext]||'application/octet-stream');
   if(ext==='.html'){const html=fs.readFileSync(file,'utf8');return res.end(html.replace('<head>','<head><meta name="cuisine-api-origin" content="http://127.0.0.1:'+server.address().port+'">'));}
   fs.createReadStream(file).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({channel:'chrome',headless:true});const ctx=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 let uploads=0,complete=0,preview=0,publications=0,withdraws=0,legacyWrites=0,review='pending';const unexpected=[];
 await ctx.addInitScript(({base})=>{localStorage.setItem('chefbuddy.studioYou',JSON.stringify({id:'fixture-owner',name:'Fixture Cook',username:'fixture'}));localStorage.setItem('cuisine.api.session',JSON.stringify({origin:base,token:'fixture-app-session'}));},{base});
 await ctx.route('**/*',async route=>{
  const r=route.request(),url=r.url(),method=r.method(),u=new URL(url);
  if(url===signed){const cors={'Access-Control-Allow-Origin':base,'Access-Control-Allow-Methods':'PUT','Access-Control-Allow-Headers':'Content-Type'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});
    assert.equal(method,'PUT');assert.equal(r.headers().authorization,undefined);assert.equal(r.headers()['content-type'],'video/mp4');uploads++;return route.fulfill({status:201,headers:cors,body:''});
  }
  if(!url.startsWith(base))return route.abort();
  if(!u.pathname.startsWith('/api/'))return route.continue();
  const json=(value,status=200)=>route.fulfill({status,json:value});
  if(u.pathname==='/api/reels/capabilities')return json({enabled:true,maxBytes:6291456});
  if(u.pathname==='/api/reels/uploads'&&method==='POST'){assert.equal(r.headers().authorization,'Bearer fixture-app-session');return json({id,uploadUrl:signed,completionDeadline:new Date(Date.now()+600000).toISOString()},201);}
  if(u.pathname==='/api/reels/uploads/'+id+'/complete'){complete++;return json({id,status:'queued'},202);}
  if(u.pathname==='/api/reels/uploads/'+id)return json({id,state:'ready'});
  if(u.pathname==='/api/reels/uploads/'+id+'/preview'){assert.equal(r.headers().authorization,'Bearer fixture-app-session');preview++;return route.fulfill({status:200,headers:{'Content-Type':'video/mp4','Content-Length':String(video.length)},body:video});}
  if(u.pathname==='/api/reels/publications'&&method==='POST'){publications++;const d=r.postDataJSON();assert.equal(d.uploadId,id);assert.equal(d.rightsConfirmed,true);assert.equal(d.publicVisibilityConfirmed,true);assert.equal(d.metadata.text,'Fixture jollof dinner');assert.equal(d.metadata.meal,'dinner');assert.equal(d.metadata.cuisine,'Ghanaian');assert.equal(d.metadata.minutes,30);return json({id:listing,status:'pending'},202);}
  if(u.pathname==='/api/reels/publications/'+listing){if(method==='DELETE'){withdraws++;review='withdrawn';}return json({id:listing,status:review});}
  if(u.pathname==='/api/reels')return json({reels:[]});
  if(u.pathname==='/api/feed'){if(method!=='GET'){legacyWrites++;return json({},403);}return json({posts:[],nextCursor:null});}
  if(u.pathname.startsWith('/api/recipes')||u.pathname.startsWith('/api/library/recipes'))return json({recipes:[],includesCommunity:true});
  if(u.pathname.startsWith('/api/studio/sessions'))return json({sessions:[],friends:[],following:[]});
  if(u.pathname.startsWith('/api/studio/inbox'))return json({requests:[],notices:[],invites:[],rsvps:[]});
  if(u.pathname==='/api/system/health'||u.pathname==='/api/health')return json({ok:true,authenticatedWrites:true});
  if(method!=='GET'&&method!=='HEAD'){unexpected.push(method+' '+u.pathname);return json({},403);}
  return json({});
 });
 const page=await ctx.newPage();let crashes=[];page.on('pageerror',e=>crashes.push(String(e).slice(0,160)));
 try{
   await page.goto(base+'/challenges/feed?compose=video',{waitUntil:'domcontentloaded',timeout:30000});
   await page.getByText('Create a cooking reel',{exact:true}).waitFor({timeout:40000});
   const chooser=page.waitForEvent('filechooser');await page.getByText('Choose video',{exact:true}).click();const picker=await chooser;await picker.setFiles(file);
   await page.getByText('Your private processed preview is ready.').waitFor({timeout:20000});
   await page.waitForFunction(()=>{const v=document.querySelector('video');return v&&v.readyState>=1&&v.videoWidth>0;},null,{timeout:15000});
   await page.getByPlaceholder('Tell us what you cooked').fill('Fixture jollof dinner');
   await page.getByText('dinner',{exact:true}).last().click();
   await page.getByPlaceholder('Cuisine, e.g. Ghanaian').fill('Ghanaian');
   await page.getByPlaceholder('Total cooking time (minutes)').fill('30');
   assert.equal(publications,0);
   await page.getByText(/I have permission to share this clip/).click();
   await page.getByText('Submit public reel for review',{exact:true}).click();
   await page.getByText('Awaiting moderation',{exact:true}).waitFor({timeout:15000});
   await page.reload();await page.getByText('Awaiting moderation',{exact:true}).waitFor({timeout:20000});
   review='approved';await page.getByText('Check review status',{exact:true}).click();await page.getByText('Approved',{exact:true}).waitFor();
   await page.getByText('Withdraw sharing',{exact:true}).click();await page.getByText('Sharing withdrawn',{exact:true}).waitFor();
   assert.deepEqual({uploads,complete,preview,publications,withdraws,legacyWrites},{uploads:1,complete:1,preview:1,publications:1,withdraws:1,legacyWrites:0});
   console.log(JSON.stringify({status:'PASS',uploads,complete,preview,publications,withdraws,legacyWrites,crashes,blockedOtherWrites:unexpected}));
 }catch(e){console.log(JSON.stringify({status:'FAILED',error:String(e).slice(0,300),body:(await page.locator('body').innerText().catch(()=>'' )).slice(0,500),uploads,complete,preview,publications,withdraws,crashes,unexpected}));process.exitCode=1;}
 finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(String(e).slice(0,200));process.exitCode=1});
