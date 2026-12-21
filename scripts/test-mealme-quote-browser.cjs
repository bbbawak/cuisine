// Run after npm run build:web. Requires playwright-core and a local Chromium binary.
// Set CHLOE_CHROMIUM_PATH to that browser; web-build path is optional.
const {chromium}=require('playwright-core');
const {createServer}=require('node:http');
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const root=path.resolve(process.argv[2] || 'web-build');
const executablePath=process.env.CHLOE_CHROMIUM_PATH;
assert(executablePath,'Set CHLOE_CHROMIUM_PATH to a local Chromium executable.');
const mime={'.html':'text/html','.css':'text/css','.js':'text/javascript','.ttf':'font/ttf','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.webp':'image/webp'};
let availability=null,calls=[],risk=[],quoteMode='hold',releaseQuote;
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
   if(endpoint==='menu')return res.end(JSON.stringify({orderable:availability,items:[{id:'fixture-only-meal',name:'Fixture Flatbread',priceCents:1197,requiresOptions:false},{id:'fixture-custom',name:'Fixture Salad',priceCents:799,requiresOptions:true}]}));
   if(endpoint==='quote'){
    const mode=quoteMode;
    if(mode==='hold')await new Promise(resolve=>{releaseQuote=resolve;});
    const ttl=mode==='short'?3000:mode==='expired'?-1000:600000;
    return res.end(JSON.stringify({quoteId:'fixture-only-quote',totalCents:1397,currency:'USD',expiresAt:new Date(Date.now()+ttl).toISOString(),checkoutUsageCredits:0,orderPlacementEnabled:mode==='unsafe'}));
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
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>localStorage.setItem('chefbuddy.onboarded','1'));
  await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():(risk.push(new URL(r.request().url()).hostname),r.abort()));
  async function load(){
   await page.goto(base+'/home/dining?q=flatbread&area=30303');
   await page.getByRole('button',{name:'MealMe Delivery',exact:true}).click();
   await page.getByText('Find restaurants',{exact:true}).click();
   await page.getByText('Fixture Kitchen',{exact:true}).waitFor();
   await page.getByText(/Source: MealMe.*Delivery/).waitFor();
   await page.getByRole('button',{name:'View menu',exact:true}).click();
   await page.getByRole('button',{name:'View live menu and prices',exact:true}).click();
   await page.getByText('Fixture Flatbread · $11.97',{exact:true}).waitFor();
   await page.getByText(/Requires item customization/).waitFor();
  }
  await load();
  await page.getByText(/Request a quote to confirm availability. No order is placed./).waitFor();
  assert.equal(await page.getByRole('button',{name:'+',exact:true}).count(),1,'customized item must not have a quantity add button');
  await page.getByRole('button',{name:'+',exact:true}).click();
  await page.getByText(/A quote sends your recipient and address to MealMe; it does not place an order or charge your card/).waitFor();
  const requestQuote=page.getByRole('button',{name:'Request checkout quote (no order)',exact:true});
  assert.equal(await requestQuote.isDisabled(),true);
  const info={'Recipient name':'Fixture only shopper','Phone':'404-555-0199','Street address':'123 Fixture Ave','City':'Atlanta','State (two letters)':'ga','ZIP':'30303'};
  for(const [field,value] of Object.entries(info))await page.getByLabel(field,{exact:true}).fill(value);
  await requestQuote.click();
  for(let i=0;i<40&&!releaseQuote;i++)await new Promise(resolve=>setTimeout(resolve,50));
  assert(releaseQuote,'fixture server must receive the pending quote before the edit');
  await page.getByLabel('City',{exact:true}).fill('Fixture edit');
  releaseQuote();
  const total=page.getByText('Quoted total: $13.97 USD',{exact:true});
  await page.waitForTimeout(400);
  assert.equal(await total.count(),0,'old response must not reappear after input changes');
  await requestQuote.waitFor();
  assert.equal(await requestQuote.isDisabled(),false);
  quoteMode='short';await requestQuote.click();
  await total.waitFor({timeout:5000});
  await page.getByText(/Live placement is disabled pending payment authorization/).waitFor();
  await page.getByText('This quote expired. Review your basket and request a new quote.',{exact:true}).waitFor({timeout:7000});
  assert.equal(await total.count(),0,'an expired total must be cleared');
  assert.equal(await page.getByRole('button',{name:/^Place order$|^Pay$|^Confirm order$/i}).count(),0);
  quoteMode='expired';await requestQuote.click();
  await page.getByText('This quote expired or could not be dated. Request a new quote.',{exact:true}).waitFor();
  assert.equal(await total.count(),0);
  quoteMode='unsafe';await requestQuote.click();
  await page.getByText('MealMe did not return a valid checkout preview. Try again.',{exact:true}).waitFor();
  assert.equal(await total.count(),0);
  assert.deepEqual(calls.map(row=>row[0]),['google','readiness','discovery','menu','quote','quote','quote','quote']);
  assert.equal(calls[4][1].address.city,'Atlanta');
  assert.equal(calls[5][1].address.city,'Fixture edit');
  console.log('PASS: actual Dining quote UI rejects late old quote after edit, clears expiry, rejects an already expired quote and malformed placement-enabled response; fixture requests only.');
  assert.deepEqual(risk,[]);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
