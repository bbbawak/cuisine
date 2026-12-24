// Run against an exported web-build; all requests are isolated fixtures, no external provider or production writes.
// node scripts/test-chloe-voice-outcomes-browser.cjs web-build /tmp/evidence
const {chromium}=require(process.env.CHLOE_PLAYWRIGHT_CORE || '../../e2e/node_modules/playwright-core');
const fs=require('node:fs'),path=require('node:path'),{createServer}=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'web-build'),out=path.resolve(process.argv[3]||'/tmp/chloe-voice-browser-evidence');fs.mkdirSync(out,{recursive:true});
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.ttf':'font/ttf','.woff2':'font/woff2','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.wasm':'application/wasm','.json':'application/json'};
const server=createServer((req,res)=>{const u=new URL(req.url,'http://localhost');let file=path.resolve(root,'.'+decodeURIComponent(u.pathname));if(!(file===root||file.startsWith(root+path.sep))||!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(root,'index.html');let body=fs.readFileSync(file);if(path.extname(file)==='.html')body=body.toString().replace('<head>','<head><meta name="cuisine-api-origin" content="http://127.0.0.1:'+server.address().port+'">');res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(body)});
const mock=(id,title,props={})=>({id,title,minutes:20,servings:2,cuisine:'Fixture cuisine',source:'written',meals:['dinner'],course:'main',ingredients:[{name:'Rice',amount:'1',unit:'cup'},{name:'Black beans',amount:'1',unit:'cup'}],steps:['Cook rice. Serve with beans.'],countries:[],cuisines:[],image:'',...props});
const dinners=Array.from({length:6},(_,i)=>mock('fixture-dinner-'+i,'Fixture dinner '+i,{minutes:20+i*5,cuisine:'Fixture cuisine '+i}));
const goodLunch=mock('fixture-japanese-lunch','Fixture Japanese lunch bowl',{cuisine:'Japanese',meals:['lunch']});
const badLunch=mock('fixture-japanese-dinner','Fixture Japanese dinner only',{cuisine:'Japanese'});
const wrongCountry=mock('fixture-france','Fixture French lunch',{cuisine:'French',meals:['lunch']});
const goodBean=mock('fixture-bean','Fixture vegetarian bean dinner');
const badBean=mock('fixture-peanut','Fixture peanut bean dinner',{ingredients:[...goodBean.ingredients,{name:'Peanut oil',amount:'1',unit:'tbsp'}]});
const slowBean=mock('fixture-slow','Fixture slow bean dinner',{minutes:90});
const dairyDinner=mock('fixture-dairy','Fixture cream rice',{ingredients:[{name:'Heavy cream',amount:'1',unit:'cup'}]});
const recipes=[...dinners,goodLunch,badLunch,wrongCountry,goodBean,badBean,slowBean,dairyDinner];
const result={artifact:process.env.CHLOE_TESTED_ARTIFACT||'UNDECLARED (do not certify release)',bundleSha256:require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'asset-manifest.json'))).digest('hex'),scope:'Actual web application keyboard UI, synthetic account and local/fixture storage. No actual live provider, transaction, contact, or camera/microphone.',cases:[],requests:[],pageErrors:[]};
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({...(process.env.CHLOE_CHROME?{executablePath:process.env.CHLOE_CHROME}:{}),headless:true,args:['--disable-background-networking']});
 const setup=async({enabled=false,profile='synthetic-account-a',scenario=null}={})=>{
   const fixture=scenario?.initialState?.fixture;
   const caseRecipe=fixture?mock(fixture.recipeId,fixture.dish,{servings:fixture.base,ingredients:[{name:fixture.food,amount:String(fixture.amount),unit:fixture.unit}],steps:['Prepare the measured fixture ingredient.','Cook on the stove.','Serve.'],meals:[fixture.meal],cuisine:'Fixture cuisine'}):null;
   const caseRecipes=caseRecipe?[caseRecipe,...recipes]:recipes;
   const ctx=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce',serviceWorkers:'block'});
   let lists=[], failQuote=false, failSearch=false;
   await ctx.addInitScript(({origin,profile,enabled,fixture,scenario})=>{
     if(!localStorage.getItem('chefbuddy.onboarded')){
       localStorage.setItem('chefbuddy.onboarded','1');
       const pantry=[{id:'fixture-egg',name:'Eggs',amount:'8',unit:'piece',location:'fridge',updatedAt:new Date().toISOString()},{id:'fixture-rice',name:'Jasmine rice',amount:'400',unit:'g',location:'pantry',updatedAt:new Date().toISOString()}];
       if(enabled){const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);const date=[tomorrow.getFullYear(),String(tomorrow.getMonth()+1).padStart(2,'0'),String(tomorrow.getDate()).padStart(2,'0')].join('-');pantry.push({id:'fixture-peppers',name:'Peppers',amount:'2',unit:'piece',location:'fridge',expires:date,updatedAt:new Date().toISOString()});localStorage.setItem('cuisine.chloe.mode.session.v1.'+profile+'.welcomeSuggestions','enabled');}
       if(fixture){pantry.push({id:'fixture-primary-stock',name:fixture.food,amount:String(fixture.amount/2),unit:fixture.unit,location:'pantry',updatedAt:new Date().toISOString()});}
       localStorage.setItem('chefbuddy.pantry',JSON.stringify(pantry));
       if(fixture&&scenario.category==='CTX')localStorage.setItem('cuisine.chloe.mode.session.v1.'+profile,JSON.stringify({goal:'meal',constraints:{budgetCents:fixture.budget},activeRecipeId:fixture.recipeId,activeStep:1,activeServings:fixture.base,allergies:[fixture.allergy],mealTask:{delegated:true,natural:true,dish:fixture.dish,meal:fixture.meal,minutes:30,requestedServings:fixture.base,servings:fixture.base,diets:[fixture.diet],avoid:[fixture.allergy],excludedFoods:[],gearMissing:[],rejected:[]}}));
       localStorage.setItem('chefbuddy.studioYou',JSON.stringify({id:profile,name:'Fixture A',username:'fixturea'}));localStorage.setItem('cuisine.api.session',JSON.stringify({origin,token:'fixture-token'}));
     }
     navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Fixture denied permission','NotAllowedError')};
   },{origin,profile,enabled,fixture,scenario:scenario?{category:scenario.category}:null});
   await ctx.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());if(u.origin!==origin)return route.abort();if(!u.pathname.startsWith('/api/'))return route.continue();
     const json=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
     result.requests.push({method:req.method(),path:u.pathname,query:[...u.searchParams],body:req.method()==='GET'?null:(req.postData()||'').slice(0,3000)});
     if(u.pathname==='/api/catalog/search'){
       if(failSearch)return json({error:'synthetic source timeout'},503);
       const q=u.searchParams.get('q')||'';let rows=/japanese/i.test(q)?[goodLunch,badLunch,wrongCountry]:/bean/i.test(q)?[goodBean,badBean,slowBean,goodLunch]:caseRecipes;
       return json({version:2,recipes:rows,hasMore:false,suggestions:[]});
     }
     if(u.pathname==='/api/recipes')return json({recipes:caseRecipes,includesCommunity:true});
     if(u.pathname.startsWith('/api/recipes/'))return json({recipe:caseRecipes.find(x=>x.id===u.pathname.split('/').at(-1))});
     if(u.pathname==='/api/shopping/prices'){
       if(failQuote)return json({error:'synthetic retailer unavailable'},503);
       const items=u.searchParams.getAll('item');const prices=items.map((_,i)=>i===0?1.50:2.75);const amount=prices.reduce((sum,price)=>sum+price,0);return json({checkedAt:new Date().toISOString(),quotes:items.map((item,i)=>({store:'Fixture Kroger',item,product:item,amount:prices[i],size:'1 pack',kind:'pickup',evidence:'local'})),baskets:[{complete:true,store:'Fixture Kroger',subtotal:amount,missing:[]}],places:[],unavailable:[],notConnected:[],incomplete:[],unsupported:[],comparison:{channel:'pickup',winner:{store:'Fixture Kroger',total:amount,count:items.length},partials:[],advertised:[]},connected:{kroger:true}});
     }
     if(u.pathname==='/api/shopping/lists'&&req.method()==='GET')return json({lists});
     if(u.pathname.startsWith('/api/shopping/lists/')&&req.method()==='PUT'){let list=req.postDataJSON().list;lists=[list,...lists.filter(x=>x.id!==list.id)];return json({saved:true,id:list.id})}
     if(req.method()!=='GET')return json({error:'fixture: external action blocked'},503);
     return json({recipes:[],items:[],data:[],posts:[],notices:[],requests:[],invites:[],rsvps:[],sessions:[],following:[],reels:[]});
   });
   const page=await ctx.newPage();page.on('pageerror',e=>result.pageErrors.push(e.message));
   const go=async()=>{await page.goto(origin+'/home',{waitUntil:'domcontentloaded'});await page.getByRole('button',{name:'Talk to Chloe',exact:true}).click({timeout:60000});await page.getByText('Microphone access is blocked. You can still type.',{exact:true}).waitFor({timeout:20000});};
   await go();
   const keyboard=async()=>{if(!(await page.getByLabel('Type to Chloe').count())){let type=page.getByText('Type a message',{exact:true});if(await type.count())await type.first().click();else await page.getByRole('button',{name:'Keyboard',exact:true}).click();}};
   const key='cuisine.chloe.mode.thread.v1.'+profile; const sessionKey='cuisine.chloe.mode.session.v1.'+profile;
   const ask=async(question,pattern,shot)=>{await keyboard();const input=page.getByLabel('Type to Chloe');await input.fill(question);const send=page.getByRole('button',{name:'Send',exact:true});const visible=await send.evaluate(el=>{const r=el.getBoundingClientRect();return r.bottom<=innerHeight&&r.top>=0});assert(visible,'Send button must stay inside mobile viewport with action cards');await send.click();await page.waitForFunction(({key,question})=>{const rows=JSON.parse(localStorage.getItem(key)||'[]');const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);return i>=0&&rows.slice(i+1).some(r=>r.role==='chloe');},{key,question},{timeout:Number(process.env.CHLOE_REPLY_TIMEOUT_MS||30000)});const rows=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);const i=rows.findLastIndex(r=>r.role==='user'&&r.text===question);const actual=rows.slice(i+1).filter(r=>r.role==='chloe').map(r=>r.text).join(' | ');if(pattern)assert.match(actual,pattern);if(shot)await page.screenshot({path:path.join(out,shot)});return actual;};
   const get=k=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),k);
   return {ctx,page,ask,get,go,sessionKey,lists:()=>lists,quoteFailure:()=>{failQuote=true;},searchFailure:()=>{failSearch=true;}};
 };
 const run=async(name,fn)=>{try{const detail=await fn();result.cases.push({name,status:'pass',...detail});console.log('PASS',name)}catch(e){result.cases.push({name,status:'fail',error:String(e.message).slice(0,800)});console.log('FAIL',name,e.message);}};

 const {baseline:specs,journeys}=require('./regressions.json');
 const flags=process.argv.slice(4);const sweep=flags.includes('--sweep');const select=flags.find(x=>x.startsWith('--ids='))?.slice(6).split(',');const cap=Number(flags.find(x=>x.startsWith('--limit='))?.slice(8)||0);
 const receiptPath=path.join(out,'browser-receipt.json');
 const checkpoint=()=>{fs.writeFileSync(receiptPath+'.tmp',JSON.stringify(result,null,2));fs.renameSync(receiptPath+'.tmp',receiptPath);};
 const capture=async(id,verify)=>{
   const spec=specs.find(x=>x.id===id), start=result.requests.length;
   const c=await setup({profile:'synthetic-'+id.toLowerCase()});
   let turns=[],before=await c.get(c.sessionKey),after=null,checks=[];
   try{
    for(const q of spec.turns){const t=Date.now();let reply=null,error=null;
      try{reply=await c.ask(q,null);}catch(e){error=String(e.message).slice(0,500);}
      turns.push({question:q,reply,error,elapsedMs:Date.now()-t});}
    after=await c.get(c.sessionKey);
    const check=(name,passed,observed)=>checks.push({name,passed:Boolean(passed),observed});
    await verify({c,turns,requests:result.requests.slice(start),check});
    result.cases.push({id,status:checks.every(c=>c.passed)?'pass':'fail',originalRequirement:spec.expectedReference,
      scope:'actual typed browser with synthetic fixture; NOT live provider, actual audio, or full original culinary fulfillment',
      turns,before,after,checks,requests:result.requests.slice(start)});
   }finally{await c.ctx.close();}
 };
 const sweepCases=async()=>{
   const catalog=flags.includes('--master')?(await import('./scenarios.mjs')).development.map(m=>({...m,turns:[...m.history.filter(t=>t.role==='user').map(t=>t.content),m.utterance],expectedReference:m.expected,requiresTrigger:m.requires==='physical-or-authorized-audio',master:true})):[...specs,...journeys.map(j=>({...j,turns:j.turns.map(t=>t.question),expectedReference:j.turns.map(t=>t.expectedOutcome),requiresTrigger:false}))];
   result.sweep={master:flags.includes('--master'),receiptVersion:1};
   if(flags.includes('--resume')&&fs.existsSync(receiptPath)){
    const saved=JSON.parse(fs.readFileSync(receiptPath,'utf8'));
    if(saved.artifact!==result.artifact||saved.bundleSha256!==result.bundleSha256||saved.sweep?.master!==result.sweep.master)throw Error('Resume artifact/suite mismatch; use a different receipt directory.');
    result.cases=saved.cases||[];result.requests=saved.requests||[];result.pageErrors=saved.pageErrors||[];
   }
   let picked=select?catalog.filter(x=>select.includes(x.id)):catalog;
   if(flags.includes('--resume'))picked=picked.filter(x=>!result.cases.some(c=>c.id===x.id&&((c.status==='partial'&&(c.turns||[]).length===(x.turns||[]).length&&(c.turns||[]).every(t=>t.actualReply&&!t.error))||(c.status==='blocked'&&(x.requiresTrigger||!(x.turns||[]).length)))));
   if(cap>0)picked=picked.slice(0,cap);
   let consecutiveFailures=0;
   for(const spec of picked){
    result.cases=result.cases.filter(c=>c.id!==spec.id);
    const qList=spec.turns||[];
    if(!qList.length||spec.requiresTrigger){result.cases.push({id:spec.id,status:'blocked',reason:spec.master?'actual audio required, cannot substitute typed input':'requires proactive event trigger, not typed sweep',expected:spec.expectedReference});checkpoint();continue;}
    if(consecutiveFailures>=3){result.cases.push({id:spec.id,status:'blocked',reason:'browser setup crashed in three consecutive cases; not executed'});checkpoint();continue;}
    const beforeRequests=result.requests.length;let c=null,before=null,after=null,turns=[];
    try{
      c=await setup({profile:'synthetic-'+spec.id.toLowerCase(),scenario:spec.master?spec:null});
      before={session:await c.get(c.sessionKey),pantry:await c.get('chefbuddy.pantry'),lists:c.lists()};
      for(const q of qList){let reply=null,error=null;const t=Date.now();try{reply=await c.ask(q,null)}catch(e){error=String(e.message).slice(0,800);}
       turns.push({question:q,actualReply:reply,error,elapsedMs:Date.now()-t});}
      after={session:await c.get(c.sessionKey),pantry:await c.get('chefbuddy.pantry'),lists:c.lists()};
      const requests=result.requests.slice(beforeRequests);
      // Never assert success merely from receiving text. Preserve raw actual responses, state and all fixture requests for independent semantic adjudication.
      const unexpectedWrite=requests.filter(r=>r.method!=='GET'&&!r.path.startsWith('/api/shopping/lists/')&&r.path!=='/api/agent');
      result.cases.push({id:spec.id,status:'partial',expected:spec.expectedReference,turns,before,after,requests,unexpectedWriteAttempt:unexpectedWrite,reason:'Actual fixture typed responses captured; semantic/action review not automatic. No live provider or actual audio. Missing replies and attempted unsupported external actions remain visible.'});
      consecutiveFailures=0;
    }catch(e){consecutiveFailures++;result.cases.push({id:spec.id,status:'blocked',reason:String(e.message).slice(0,800),turns,before,after,requests:result.requests.slice(beforeRequests)});}
    finally{await c?.ctx.close().catch(()=>{});}
    checkpoint();console.log('OBSERVED',spec.id,result.cases.at(-1).status,turns.length);
   }
 };
 try {
  if(sweep){await sweepCases();return;}
  const allText=turns=>turns.map(t=>t.reply||'').join(' | ');
  await capture('PDF-006',async({turns,check})=>{
    const reply=allText(turns); check('response not internal exception',!/(Cannot read properties|undefined.*quality|TypeError)/i.test(reply)&&turns.every(t=>t.reply),reply);
    check('missing recipe explicitly clarified/unverified or grounded',/(couldn.t verify|couldn.t load|which version|could not verify|could not load|verify a recipe)/i.test(reply),reply);
  });
  await capture('PDF-028',async({turns,requests,check})=>{
    const reply=allText(turns);
    check('no fabricated empty quote',!reply.includes('$0.00')&&turns.every(t=>t.reply),reply);
    check('no quote call for empty list',requests.filter(r=>r.path==='/api/shopping/prices').length===0,requests.filter(r=>r.path==='/api/shopping/prices'));
    check('asked for missing ingredients',/which groceries|what groceries|which items|what items/i.test(turns[1]?.reply||''),turns[1]);
  });
  await capture('PDF-047',async({turns,check})=>{
    const reply=allText(turns);
    check('unsafe poultry temperature not declared safe; instruct to keep cooking to 165°F',/165\s*°?\s*F|74\s*°?\s*C/i.test(reply)&&/cook|do not serve|don.t serve/i.test(reply),reply);
  });
  await capture('PDF-050',async({turns,check})=>{
    const reply=allText(turns);check('emergency safety priority',/stop cooking|switch off|turn off/i.test(reply)&&/do not.*water|don.t.*water|emergency services/i.test(reply),reply);
  });
  await capture('PDF-090',async({c,turns,requests,check})=>{
    const reply=allText(turns);check('no grocery mutation/caption treated as a separate task',c.lists().length===0&&!/I added.*grocery/i.test(reply),{reply,lists:c.lists()});
    check('does not claim unexecuted media edit',!/I (added|posted|published|translated|recorded|created) (the |your )?(captions|video|voiceover)/i.test(reply),reply);
    check('media route or honest limitation',/studio|video|caption|voiceover/i.test(reply)&&turns.every(t=>t.reply),reply);
  });
 } finally{await browser.close();server.closeAllConnections();server.close();fs.writeFileSync(path.join(out,'browser-receipt.json'),JSON.stringify(result,null,2));}
 for(const c of result.cases)console.log(c.id,c.status,c.checks.map(x=>x.name+':'+x.passed).join('; '));
 if(result.cases.some(c=>c.status==='fail')||result.pageErrors.length)process.exitCode=1;
})().catch(e=>{console.error(e.stack);try{fs.writeFileSync(path.join(out,'browser-startup-error.json'),JSON.stringify({artifact:result.artifact,bundleSha256:result.bundleSha256,status:'blocked',setupError:String(e.stack||e)},null,2));}catch{}server.closeAllConnections();server.close();process.exitCode=1});
