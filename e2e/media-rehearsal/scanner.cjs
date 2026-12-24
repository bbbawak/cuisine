const assert=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path'),{createServer}=require('node:http');
const {chromium,root,launch,args,fixtureDir,cleanup,screenshot}=require('./common.cjs');
const base=p.join(root,'web-build');
assert.ok(fs.existsSync(p.join(base,'index.html')), 'Build current web app first: npm run build:web');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.ttf':'font/ttf','.wasm':'application/wasm','.json':'application/json'};
const server=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');let f=p.resolve(base,'.'+u.pathname);if(!f.startsWith(base+p.sep)&&f!==base){res.writeHead(403);return res.end()}if(!fs.existsSync(f)||!fs.statSync(f).isFile())f=p.join(base,'index.html');res.setHeader('Content-Type',mime[p.extname(f)]||'application/octet-stream');fs.createReadStream(f).pipe(res)});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await launch();
 try {
 const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
 await page.addInitScript(()=>{localStorage.setItem('chefbuddy.onboarded','1');window.BarcodeDetector=undefined;window.denyCam=true;const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async args=>{if(window.denyCam&&args.video)throw new DOMException('Test denied','NotAllowedError');const s=await g(args);window.lastTestMedia=s;return s}});
 let scans=0;
 await page.route('**/*',async rt=>{const q=rt.request(),u=new URL(q.url());
 if(u.pathname.includes('/pantry/barcode/')){scans++;assert.match(u.pathname,/3017620422003$/);return rt.fulfill({json:{found:true,edible:true,name:'Nutella Test',brand:'Ferrero',barcode:'3017620422003',source:'fixture'}})}
 if(u.origin!==origin||u.pathname.startsWith('/api/'))return rt.fulfill({status:503,json:{error:'Local fixture only'}});
 return rt.continue()});
 await page.goto(origin+'/profile/pantry');await page.getByText('Scan / receipt',{exact:true}).click();await page.getByText('Scan barcode',{exact:true}).click();
 await page.getByText('Open barcode camera',{exact:true}).click();await page.getByText('Camera permission was denied. Upload a photo instead.',{exact:true}).waitFor({timeout:25000});assert.equal(scans,0);console.log('PASS barcode camera denial no lookup');await screenshot(page,'scanner-camera-denied.png');
 await page.evaluate(()=>window.denyCam=false);await page.getByText('Open barcode camera',{exact:true}).click();
 await page.waitForFunction(()=>[...document.querySelectorAll('input')].some(e=>e.value==='Nutella Test'),null,{timeout:40000});
 assert.equal(scans,1); assert.equal(await page.evaluate(()=>window.lastTestMedia.getTracks().every(t=>t.readyState==='ended')),true);
 await screenshot(page,'scanner-decoded.png');await page.getByText('Save to My Kitchen',{exact:true}).click();await page.reload();await page.getByText(/Nutella Test/i).first().waitFor(); const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('chefbuddy.pantry')||'[]').find(r=>/nutella test/i.test(r.name)));
 assert.equal(stored.barcode,'3017620422003');await screenshot(page,'scanner-saved.png');console.log('PASS real ZXing WASM from synthetic camera, exact barcode, one lookup, camera stopped, saved/reloaded');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(()=>{server.closeAllConnections();server.close();cleanup()});
