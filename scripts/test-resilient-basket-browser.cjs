// Run after npm run build:web. Requires playwright-core and a local Chromium binary.
// Set CHLOE_CHROMIUM_PATH to that browser; web-build path is optional.
const {chromium}=require('playwright-core');
const {createServer}=require('node:http');
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const root=path.resolve(process.argv[2] || 'web-build');
const executablePath=process.env.CHLOE_CHROMIUM_PATH;
assert(executablePath,'Set CHLOE_CHROMIUM_PATH to a local Chromium executable.');
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.ttf':'font/ttf','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp'};
let calls=[],risk=[],cilantroAttempts=0;
const server=createServer(async (req,res)=>{
 const uri=new URL(req.url,'http://localhost');
 if(uri.pathname.startsWith('/api/')){
  res.setHeader('Content-Type','application/json');
  if(uri.pathname==='/api/dining/search'){calls.push(['google']);return res.writeHead(503).end(JSON.stringify({code:'dining_provider_unconfigured',error:'Unconfigured'}));}
  if(uri.pathname==='/api/commerce/discovery/readiness'){calls.push(['readiness']);return res.end(JSON.stringify({ready:true}));}
  if(uri.pathname.startsWith('/api/commerce/')){
   const endpoint=uri.pathname.split('/').at(-1);let text='';for await(const chunk of req)text+=chunk;
   const parsed=JSON.parse(text);calls.push([endpoint,parsed]);
   if(endpoint==='discovery')return res.end(JSON.stringify({status:'ok',stores:[{id:'fixture-only-store',name:'Fixture Kitchen',city:'Atlanta',region:'GA',open:true,orderable:true}],location:{longitude:-84.38,latitude:33.75}}));
   if(endpoint==='menu'){
    let rows=[];
    if(parsed.query==='lime')rows=[{id:'lime',name:'Fresh lime',priceCents:70,requiresOptions:false}];
    if(parsed.query==='cilantro'&&++cilantroAttempts===1)return res.writeHead(504).end(JSON.stringify({error:'Timed out; availability unknown'}));
    if(parsed.query==='fresh coriander leaves')rows=[{id:'herb',name:'Fresh coriander leaves bunch',priceCents:150,requiresOptions:false},{id:'ground',name:'Ground coriander powder',priceCents:300,requiresOptions:false}];
    if(parsed.query==='case of water')rows=[{id:'water',name:'Water case 24 bottles',priceCents:899,requiresOptions:false}];
    return res.end(JSON.stringify({orderable:true,items:rows}));
   }
   if(endpoint==='quote'){
    const water=parsed.items.some(i=>i.id==='water');
    const provenance={checkoutChannel:'MealMe',merchant:'Fixture Kitchen',orderService:'Fixture order service',deliveryProvider:null};
    return res.end(JSON.stringify({quoteId:water?'fixture-revised':'fixture-original',totalCents:water?1499:599,currency:'USD',expiresAt:new Date(Date.now()+600000).toISOString(),checkoutUsageCredits:0,orderPlacementEnabled:false,provenance,fulfillmentEvidence:{etaMinutes:water?75:25,weightGrams:water?12500:300,sameTrip:water?false:true}}));
   }
   risk.push(uri.pathname);return res.writeHead(500).end('{}');
  }
  return res.end('{}');
 }
 let file=path.resolve(root,'.'+decodeURIComponent(uri.pathname));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())file=path.join(root,'index.html');
 res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
 if(file.endsWith('/index.html'))return res.end(fs.readFileSync(file,'utf8').replace('<head>','<head><meta name="cuisine-api-origin" content="http://127.0.0.1:'+server.address().port+'">'));
 fs.createReadStream(file).pipe(res);
});
;(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({executablePath,headless:true,args:['--disable-background-networking']});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  const proofDir=process.env.CHLOE_BASKET_ARTIFACT_DIR;
  const proof=async name=>{if(proofDir)await page.screenshot({path:path.join(proofDir,name)});};
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('chefbuddy.onboarded','1'));
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():(risk.push(new URL(r.request().url()).hostname),r.abort()));
  await page.goto(base+'/home/market?q=lime&area=30303');
  await page.getByRole('button',{name:'Delivery',exact:true}).first().click();
  await page.getByRole('button',{name:'Search MealMe delivery',exact:true}).click();
  await page.getByText('Fixture Kitchen',{exact:true}).waitFor();
  await page.getByRole('button',{name:'View menu',exact:true}).click();
  await page.getByRole('button',{name:'View live menu and prices',exact:true}).click();
  await page.getByText('Fresh lime · $0.70',{exact:true}).waitFor();
  await page.getByRole('button',{name:'+',exact:true}).first().click();
  async function search(q){await page.getByLabel('Search menu for another item',{exact:true}).fill(q);await page.getByRole('button',{name:'Search menu',exact:true}).click();}
  await search('cilantro');
  await page.getByText('Fresh coriander leaves bunch · $1.50',{exact:true}).waitFor();
  assert.equal(await page.getByText(/Ground coriander powder/).count(),0);
  assert.equal(cilantroAttempts,2);
  await page.getByRole('button',{name:'+',exact:true}).nth(1).click();
  for(const [field,value] of Object.entries({'Recipient name':'Fixture shopper','Phone':'404-555-0199','Street address':'123 Fixture Ave','City':'Atlanta','State (two letters)':'ga','ZIP':'30303'}))await page.getByLabel(field,{exact:true}).fill(value);
  const request=page.getByRole('button',{name:'Request checkout quote (no order)',exact:true});
  await request.click();
  await page.getByText('Quoted total: $5.99 USD',{exact:true}).waitFor();
  await page.getByText(/Delivery estimate: 25 min. Basket weight: 0.3 kg/).waitFor();
  await proof('01-original-fixture-quote.png');
  await search('case of water');await page.getByText('Water case 24 bottles · $8.99',{exact:true}).waitFor();
  assert.equal(await page.getByText('Quoted total: $5.99 USD',{exact:true}).count(),1,'search alone must not add water');
  await page.getByRole('button',{name:'+',exact:true}).nth(2).click();
  assert.equal(await page.getByText('Quoted total: $5.99 USD',{exact:true}).count(),0);
  await page.getByText('Previous basket (reference only)',{exact:true}).waitFor();
  await proof('02-previous-quote-reference.png');
  await request.click();
  await page.getByText('Quoted total: $14.99 USD',{exact:true}).waitFor();
  await page.getByText(/Same-trip capacity: Provider reports a different trip is required/).first().waitFor();
  await page.getByText(/Checkout channel: MealMe · Merchant: Fixture Kitchen · Order service: Fixture order service · Delivery provider: Unknown/).waitFor();
  await proof('03-revised-fixture-quote.png');
  await page.getByRole('button',{name:'Restore previous basket',exact:true}).click();
  await page.getByText('Previous basket restored. Request a fresh quote.',{exact:true}).waitFor();
  await proof('04-restored-fresh-quote-required.png');
  assert.equal(await page.getByText('Quoted total: $14.99 USD',{exact:true}).count(),0);
  await request.click();
  await page.getByText('Quoted total: $5.99 USD',{exact:true}).waitFor();
  const quotes=calls.filter(row=>row[0]==='quote').map(row=>row[1].items.map(i=>i.id));
  assert.deepEqual(quotes,[['lime','herb'],['lime','herb','water'],['lime','herb']]);
  assert.deepEqual(calls.filter(row=>row[0]==='menu').map(row=>row[1].query),['lime','cilantro','cilantro','fresh coriander leaves','case of water']);
  assert.deepEqual(risk,[]);assert.deepEqual(errors,[]);
  assert.equal(await page.getByRole('button',{name:/^Place order$|^Pay$/i}).count(),0);
  console.log('PASS: fixture lime+coriander browser quote $5.99/25min; timed-out cilantro retried once then synonym after zero; case of water required explicit add, invalidated old quote, revised $14.99/75min and different-trip evidence; restored original requests fresh quote; unknown delivery carrier; no orders or external requests.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
