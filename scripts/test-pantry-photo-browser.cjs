const assert=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path'),{createServer}=require('node:http');
// Standalone local/browser regression; provider calls are always intercepted.
const {chromium}=require(process.env.CUISINE_PLAYWRIGHT_MODULE || 'playwright');
const base=p.resolve(process.argv[2] || 'web-build');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.ttf':'font/ttf','.wasm':'application/wasm'};
const server=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');let f=p.join(base,u.pathname);if(!fs.existsSync(f)||!fs.statSync(f).isFile())f=p.join(base,'index.html');res.setHeader('Content-Type',mime[p.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)});
const pic=p.resolve(process.argv[3] || 'web/photos/jollof.png');
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath:process.env.CUISINE_CHROME_PATH || undefined,args:['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'],headless:true});
 try {
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
 await page.addInitScript(()=>{localStorage.setItem('chefbuddy.onboarded','1');const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async args=>{const s=await g(args);window.lastTestMedia=s;return s}});
 let release, arrived, finished, releaseUpload, startedUpload, seq=0;
 const held=new Promise(r=>release=r);const started=new Promise(r=>arrived=r);const replied=new Promise(r=>finished=r);
 const uploadHeld=new Promise(r=>releaseUpload=r);const uploadArrived=new Promise(r=>startedUpload=r);
 await page.route('**/*',async rt=>{const q=rt.request(),u=new URL(q.url());
  if(u.pathname==='/api/pantry/read'){
   const first=++seq===1;
   if(first){arrived();await held;} else {startedUpload();await uploadHeld;}
   await rt.fulfill({json:{items:[{name:first?'Obsolete rice':'Current apples',quantity:'2',unit:'piece'}]}}).catch(()=>{});
   if(first)finished();
   return;
  }
  if(u.origin!==origin||u.pathname.startsWith('/api/'))return rt.fulfill({status:503,json:{error:'Local fixture only'}});
  return rt.continue();
 });
 const open=async()=>{await page.goto(origin+'/profile/pantry');await page.getByText('Scan / receipt',{exact:true}).click();};
 const file=async(text)=>{const c=page.waitForEvent('filechooser');await page.getByText(text,{exact:true}).click();await (await c).setFiles(pic)};
 const food=()=>page.getByPlaceholder('Food',{exact:true}).first().inputValue();
 await open();await page.getByText('Scan receipt',{exact:true}).click(); await file('Upload a receipt photo');
 await Promise.race([started,new Promise((_,reject)=>{const t=setTimeout(()=>reject(new Error('The receipt request never started')),10000);t.unref()})]);
 await page.getByText('Back',{exact:true}).click();
 await page.getByText('Quick add',{exact:true}).click();
 await page.getByPlaceholder('6 eggs, 2 plantains, 1 bag of spinach').fill('3 eggs');
 await page.getByText('Review',{exact:true}).click();
 assert.match(await food(),/egg/i);
 release();await replied;
 await page.waitForTimeout(350);
 assert.match(await food(),/egg/i,'A photo response from an abandoned receipt flow overwrote the active review');
 console.log('PASS abandoned receipt response cannot replace active manual review');
 await open();await page.getByText('Live camera',{exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('video')?.videoWidth>0);
 await file('Upload a photo instead');
 await Promise.race([uploadArrived,new Promise((_,reject)=>{const t=setTimeout(()=>reject(new Error('The replacement upload never started')),10000);t.unref()})]);
 assert.equal(await page.evaluate(()=>window.lastTestMedia.getTracks()[0].readyState),'ended','Camera remains live while the replacement upload reads');
 releaseUpload();
 await page.waitForFunction(()=>[...document.querySelectorAll('input')].some(e=>e.value==='Current apples'));
 assert.equal(await page.evaluate(()=>window.lastTestMedia.getTracks()[0].readyState),'ended');
 await page.getByText('Save to My Kitchen',{exact:true}).click();
 await page.reload();
 await page.getByText(/current apples/i).first().waitFor();
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('chefbuddy.pantry')||'[]').find(r=>/current apples/i.test(r.name))?.amount),'2');
 console.log('PASS replacement upload releases the camera and saves 2 pieces across reload');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>{server.closeAllConnections();server.close()});
