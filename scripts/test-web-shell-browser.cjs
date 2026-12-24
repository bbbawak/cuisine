// Real isolated Chromium service-worker migration fixture. No production mutation,
// no actual Expo UI or provider actions. Uses the actual startup and SW source.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'),os=require('node:os'),{createServer}=require('node:http');
const {chromium}=require(process.env.CUISINE_PLAYWRIGHT_CORE||'../e2e/node_modules/playwright-core');
const {installWebShell}=require('./web-shell.cjs');
const source=fs.readFileSync(require.resolve('../public/cuisine-sw.js'),'utf8').replace('__RELEASE__','new-fixture');
const offline=fs.readFileSync(require.resolve('../public/offline.html'),'utf8');
const previous=`const CACHE='cuisine-offline-old-fixture'; self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.add('/offline.html')))); self.addEventListener('activate',e=>e.waitUntil(self.clients.claim())); self.addEventListener('message',e=>{if(e.data?.type==='CUISINE_ACTIVATE_UPDATE')e.waitUntil(self.skipWaiting());}); self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(()=>caches.open(CACHE).then(c=>c.match('/offline.html'))));});`;
const oldBoot=`<script>if("serviceWorker"in navigator)window.addEventListener("load",()=>{let once=false;navigator.serviceWorker.addEventListener("controllerchange",()=>{if(once)return;once=true;location.reload()});navigator.serviceWorker.register("/cuisine-sw.js").then(reg=>{if(reg.waiting)reg.waiting.postMessage({type:"CUISINE_ACTIVATE_UPDATE"})}).catch(()=>{})});</script>`;
const base='<html><head><meta name="theme-color" content="#111113"><script defer src="/static/js/fixture-main.js"></script></head><body><div id="root"></div></body></html>';
const fixed=installWebShell(base);
let release='old';let unavailable=false;let documents=[];
const server=createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 if(unavailable){documents.push({path:url.pathname,release,networkFailure:true,at:Date.now()});req.socket.destroy();return;}
 res.setHeader('Cache-Control','no-store, must-revalidate');
 if(url.pathname==='/cuisine-sw.js'){res.setHeader('Content-Type','text/javascript');res.end(release==='old'?previous:source);return;}
 if(url.pathname==='/offline.html'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(offline);return;}
 if(url.pathname==='/static/js/fixture-main.js'){res.setHeader('Content-Type','text/javascript');setTimeout(()=>res.end(`document.getElementById('root').innerHTML='<h1>Actual application fixture</h1><a href="/discover">Discover</a>';window.__fixtureReady=true;`),1200);return;}
 documents.push({path:url.pathname,release,at:Date.now()});
 res.setHeader('Content-Type','text/html; charset=utf-8');
 res.end(release==='old'?base.replace('</head>',oldBoot+'</head>').replace('<div id="root"></div>','<div id="root"><div id="legacy-shell" style="background:#FAFAF8;color:#234736"><h1>What are we cooking today?</h1><nav>Home Discover Chloe Community You</nav></div></div>'):fixed);
});
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'cuisine-pwa-fixture-'));
const out=process.env.CUISINE_BROWSER_EVIDENCE_DIR;
const receipt={scope:'actual local Chromium, synthetic delayed main, actual startup helper + worker source, old worker migration + simulated server socket failure fixture',checks:[],documents};
const check=(name,observed,expected=true)=>{receipt.checks.push({name,observed,expected});assert.deepEqual(observed,expected,name);};
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const c=await chromium.launchPersistentContext(profile,{headless:true,...(process.env.CUISINE_CHROME?{executablePath:process.env.CUISINE_CHROME}:{}),args:['--disable-background-networking','--no-sandbox','--disable-dev-shm-usage'],serviceWorkers:'allow',viewport:{width:390,height:844}});
 try {
  let p=c.pages()[0]||await c.newPage();
  await p.goto(origin+'/home',{waitUntil:'commit'});
  await p.locator('#legacy-shell').waitFor({state:'visible'});
  check('legacy stale shell is visibly old',await p.locator('#legacy-shell h1').innerText(),'What are we cooking today?');
  await p.waitForFunction(()=>navigator.serviceWorker.controller!==null,{timeout:15000});
  await p.waitForFunction(()=>window.__fixtureReady===true,{timeout:15000});
  await p.evaluate(async()=>{const cache=await caches.open('unrelated-fixture');await cache.put('/unrelated',new Response('fixture'));});
  check('legacy owned cache exists',await p.evaluate(async()=>(await caches.keys()).includes('cuisine-offline-old-fixture')));
  release='new';
  const start=documents.length;
  await p.goto(origin+'/home',{waitUntil:'commit'});
  await p.locator('#cuisine-shell').waitFor({state:'visible'});
  check('fresh delayed main displays noninteractive truthful loader',await p.locator('#cuisine-shell').innerText(),'cuisine.\nLoading Cuisine…');
  check('dark boot matches actual default',await p.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(17, 17, 19)');
  check('no legacy shell or navigational mock',await p.locator('#legacy-shell, #cuisine-shell nav, #cuisine-shell button, #cuisine-shell a').count(),0);
  if(out)await p.screenshot({path:path.join(out,'fixed-dark-loader.png')});
  await p.waitForFunction(()=>window.__fixtureReady===true);
  check('main replaced loader',await p.locator('#cuisine-shell').count(),0);
  await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update().catch(()=>{});});
  await p.waitForFunction(async()=>Boolean((await navigator.serviceWorker.getRegistration())?.waiting),{timeout:15000});
  await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();r.waiting.postMessage({type:'CUISINE_ACTIVATE_UPDATE'});});
  await p.waitForTimeout(900);
  check('legacy activation message no longer forces the pending update',await p.evaluate(async()=>Boolean((await navigator.serviceWorker.getRegistration())?.waiting)));
  check('new document did not forcibly reload',documents.length-start,1);
  await p.close();
  await new Promise(r=>setTimeout(r,700));p=await c.newPage();
  await p.goto(origin+'/kitchen',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(async()=>{const keys=await caches.keys();return keys.includes('cuisine-offline-new-fixture')&&!keys.includes('cuisine-offline-old-fixture')},{timeout:15000});
  check('unrelated cache preserved',await p.evaluate(async()=>(await caches.keys()).includes('unrelated-fixture')));
  check('only offline document in new release cache',await p.evaluate(async()=>(await (await caches.open('cuisine-offline-new-fixture')).keys()).map(r=>new URL(r.url).pathname)),['/offline.html']);
  await p.evaluate(()=>localStorage.setItem('chefbuddy.theme','light'));
  await p.reload({waitUntil:'commit'});await p.locator('#cuisine-shell').waitFor({state:'visible'});
  check('stored porcelain selection applied before main',await p.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(250, 250, 248)');
  check('actual startup scheme equals saved preference',await p.evaluate(()=>document.documentElement.dataset.cuisineColorScheme),'light');
  if(out)await p.screenshot({path:path.join(out,'fixed-light-loader.png')});
  await p.waitForFunction(()=>window.__fixtureReady===true);
  unavailable=true;await p.goto(origin+'/discover',{waitUntil:'domcontentloaded'});
  check('genuine offline page supplied by active worker',await p.locator('h1').innerText(),'You’re offline');
  check('offline follows saved porcelain appearance',await p.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgb(250, 250, 248)');
  if(out)await p.screenshot({path:path.join(out,'fixed-offline-light.png')});
  unavailable=false;await p.getByRole('button',{name:'Try again'}).click();await p.waitForFunction(()=>window.__fixtureReady===true);
  check('retry after connection restored gets fresh app',await p.locator('h1').innerText(),'Actual application fixture');
  console.log(JSON.stringify(receipt,null,2));
 }finally{await c.close();server.close();if(out)fs.writeFileSync(path.join(out,'worker-migration-receipt.json'),JSON.stringify(receipt,null,2));fs.rmSync(profile,{recursive:true,force:true});}
})().catch(e=>{receipt.error=String(e.stack||e);if(out)fs.writeFileSync(path.join(out,'worker-migration-receipt.json'),JSON.stringify(receipt,null,2));console.error(e.stack);server.close();process.exitCode=1});
