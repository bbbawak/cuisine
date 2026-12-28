const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {installWebShell,THEME_SCRIPT,WORKER_BOOT}=require('./web-shell.cjs');
const input='<html><head><meta name="theme-color" content="#111113"><script defer src="/static/js/main.current.js"></script></head><body><div id="root"></div></body></html>';
const old='<html><head><script>if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.addEventListener("controllerchange",()=>location.reload()));</script></head><body><div id="root"><style>body{background:#FAFAF8;color:#234736}</style><div id="cuisine-shell"><h1>What are we cooking today?</h1><div><nav>Home Discover Chloe Community You</nav></div></div><script>if(!location.pathname)document.getElementById("cuisine-shell").remove()</script></div></body></html>';
const js=html=>html.replace(/^<script[^>]*>|<\/script>$/g,'');
test('fresh or old finalized shell shows real neutral loading state, not old app controls',()=>{
 for(const html of [input,old]){
  const result=installWebShell(html);
  assert.match(result,/id="cuisine-shell" role="status"/);
  assert.match(result,/Loading Cuisine/);
  assert.doesNotMatch(result,/What are we cooking today|#234736|<nav>|controllerchange|location\.reload|CUISINE_ACTIVATE_UPDATE/);
  assert.doesNotMatch(result,/<(?:button|a|input)\b/);
  assert.match(result,/pointer-events:none/);
  assert.equal(installWebShell(result),result);
  assert.equal((result.match(/id="cuisine-startup-theme"/g)||[]).length,1);
 }
 assert.match(installWebShell(input),/main.current.js/);
 assert.throws(()=>installWebShell(input.replace('<div id="root"></div>','<div id="root"><main>Real app</main></div>')),/refusing/);
});
test('before main executes, actual appearance setting is initialized synchronously',()=>{
 const scenarios=[['dark',true,'dark','#000000'],['light',true,'light','#FFFFFF'],['system',false,'light','#FFFFFF'],['system',true,'dark','#000000'],['invalid',false,'light','#FFFFFF'],[null,false,'light','#FFFFFF']];
 for(const [saved,systemDark,scheme,color] of scenarios){
  const root={dataset:{},style:{}},meta={};
  vm.runInNewContext(js(THEME_SCRIPT),{document:{documentElement:root,querySelector:()=>({setAttribute:(k,v)=>{meta[k]=v}})},localStorage:{getItem:k=>{assert.equal(k,'chefbuddy.theme');return saved}},matchMedia:()=>({matches:systemDark})});
  assert.equal(root.dataset.cuisineColorScheme,scheme);assert.equal(root.style.colorScheme,scheme);assert.equal(meta.content,color);
 }
 const root={dataset:{},style:{}};
 vm.runInNewContext(js(THEME_SCRIPT),{document:{documentElement:root,querySelector:()=>null},localStorage:{getItem:()=>{throw Error('storage denied')}},matchMedia:()=>({matches:false})});
 assert.equal(root.dataset.cuisineColorScheme,'light');
});
test('worker registers with cache bypass and does not force activation or reload',async()=>{
 let load,registered,forced=false;
 vm.runInNewContext(js(WORKER_BOOT),{window:{addEventListener:(event,fn,options)=>{assert.equal(event,'load');assert.equal(options.once,true);load=fn;}},navigator:{serviceWorker:{register:(url,options)=>{registered=[url,options.updateViaCache];return Promise.resolve({waiting:{postMessage:()=>{forced=true}}})},addEventListener:()=>{forced=true}}},location:{reload:()=>{forced=true}}});
 load();await Promise.resolve();assert.deepEqual(registered,['/cuisine-sw.js','none']);assert.equal(forced,false);
});
test('SPA navigation and worker are no-store, API and hashed static cache policies preserved',()=>{
 const config=JSON.parse(fs.readFileSync(require.resolve('../vercel.json'),'utf8'));
 const wildcard=config.headers.find(h=>h.source.includes('(?!'));
 const re=new RegExp('^'+wildcard.source+'$');
 for(const path of ['/','/home','/discover','/kitchen','/community','/cook/recipe','/cuisine-sw.js','/asset-manifest.json'])assert.ok(re.test(path),path);
 for(const path of ['/api/recipes','/static/js/main.40233661.js','/photos/dish.jpg','/pwa/icon.png'])assert.ok(!re.test(path),path);
 assert.match(wildcard.headers.find(h=>h.key==='Cache-Control').value,/no-store/);
 const worker=config.headers.find(h=>h.source==='/cuisine-sw.js');
 assert.match(worker.headers.find(h=>h.key==='Cache-Control').value,/no-store/);
 assert.match(config.headers.find(h=>h.source==='/static/(.*)').headers[0].value,/immutable/);
});
