// Real browser interaction of the production ChloeCommerceCard component,
// with fixture account/session/provider and lightweight Button/Field primitives.
// No live provider, network calls, authentication, or microphone exercised.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'chloe-card-fixture-'));
const write=(n,s)=>{const p=path.join(temp,n);fs.writeFileSync(p,s);return p;};
const webpack=require('webpack');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const loader=write('loader.cjs',`const ts=require(${JSON.stringify(require.resolve('typescript'))});module.exports=function(source){return ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2020}}).outputText};`);
const fixture=write('fixture.js',`
import {createCommerceSession} from ${JSON.stringify(path.join(root,'shared/chloe-commerce-session.js'))};
const products={limes:{id:'lime',name:'Fresh lime',priceCents:100,requiresOptions:false},cilantro:{id:'cil',name:'Cilantro bunch',priceCents:200,requiresOptions:false},water:{id:'water',name:'Water case 24 pack',priceCents:1000,requiresOptions:false}};
window.fixtureCalls=[];
let current='a';
export const chloeCommerce=createCommerceSession({providerFor:()=>({
 discover:async()=>({status:'ok',stores:[{id:'fixture',name:'Fixture Market'}]}),
 menu:async({query})=>({items:products[query]?[products[query]]:[],orderable:true}),
 quote:async(input)=>{window.fixtureCalls.push(input.items.map(i=>i.id+':'+i.quantity));return {quoteId:'test-'+window.fixtureCalls.length,totalCents:input.items.reduce((n,i)=>n+Object.values(products).find(p=>p.id===i.id).priceCents*i.quantity,100),orderApiFeeCents:0,currency:'USD',expiresAt:new Date(Date.now()+600000).toISOString(),fulfillment:input.fulfillment,orderPlacementEnabled:false};}
})});
export async function ensureChloeCommerce(id){if(current!==id)return false;chloeCommerce.activate(id);return true;}
export function setAccount(id){current=id;chloeCommerce.activate(id);}
export async function studioVoiceAccount(){return current;}
export function onStudioVoiceAccountChange(){return ()=>{};}
window.fixtureSnapshot=()=>chloeCommerce.view();
`);
const primitives=write('primitives.jsx',`
import React from 'react';
export const Button=({label,onPress,disabled})=><button disabled={disabled} onClick={onPress}>{label}</button>;
export const Field=({label,value,onChangeText})=><label>{label}<input value={value} onChange={e=>onChangeText(e.target.value)}/></label>;
export const useTheme=()=>({colors:{surface:'#fff',line:'#bbb',text:'#111',textMuted:'#555'}});
export const View=({children})=><div>{children}</div>;
export const Text=({children,accessibilityRole})=>accessibilityRole==='header'?<h2>{children}</h2>:<p>{children}</p>;
`);
const entry=write('entry.jsx',`
import React,{useState} from 'react';import {createRoot} from 'react-dom/client';
import {ChloeCommerceCard} from ${JSON.stringify(path.join(root,'src/features/commerce/ChloeCommerceCard.tsx'))};
import {setAccount} from './fixture';
function App(){const [account,set]=useState('a');return <><button onClick={()=>{setAccount('b');set('b')}}>Switch account</button><ChloeCommerceCard accountId={account}/></>;}
setAccount('a');createRoot(document.getElementById('root')).render(<App/>);
`);
const config={mode:'development',devtool:false,entry,output:{path:temp,filename:'bundle.js'},resolve:{extensions:['.jsx','.tsx','.js'],modules:[path.join(root,'node_modules'),'node_modules'],alias:{'@/lib/chloeCommerce$':fixture,'@/lib/studio$':fixture,'@/kit/Button$':primitives,'@/features/menu/ui$':primitives,'@/theme/ThemeProvider$':primitives,'react-native$':primitives}},module:{rules:[{test:/\.[jt]sx$/,use:loader}]}};
(async()=>{
 let browser,server;
 try{
  await new Promise((resolve,reject)=>webpack(config,(err,stats)=>err||stats.hasErrors()?reject(err||Error(stats.toString({errors:true} ))):resolve()));
  server=http.createServer((req,res)=>{if(req.url==='/bundle.js'){res.setHeader('Content-Type','application/javascript');res.end(fs.readFileSync(path.join(temp,'bundle.js')));}else{res.setHeader('Content-Type','text/html');res.end('<div id="root"></div><script src="/bundle.js"></script>');}});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);
  const button=name=>page.getByRole('button',{name,exact:true});
  const say=async text=>{await page.getByLabel('Ask Chloe about this basket').fill(text);await button('Update smart basket').click();await page.waitForFunction(()=>!window.fixtureSnapshot().busy);};
  const select=async items=>{
   await page.getByLabel('Discovery ZIP').fill('30303');await button('Use ZIP and find stores').click();await button('Choose Fixture Market').click();
   for(const item of items)await button('Select exact product: '+item).click();
   for(const [label,value] of Object.entries({'Recipient name':'Fixture','Phone':'2025550100','Street address':'Synthetic address','City':'Fixture city','State code':'GA'}))await page.getByLabel(label,{exact:true}).fill(value);
   await button('Review address and request quote (no purchase)').click();await page.getByText(/Current provider receipt:/).waitFor();
  };
  await say('Get me two limes and a bunch of cilantro before dinner');await select(['Fresh lime','Cilantro bunch']);assert.match(await page.getByText(/Current provider receipt:/).innerText(),/\$5\.00/);
  assert.equal(await button('Approve exact quote review (no purchase)').isDisabled(),true);await page.getByText(/Before-dinner deadline requested/).waitFor();
  await say('Add a case of water');await page.getByText(/Previous basket reference:/).waitFor();assert.equal(await page.getByText(/Current provider receipt:/).count(),0);
  await select(['Fresh lime','Cilantro bunch','Water case 24 pack']);assert.match(await page.getByText(/Current provider receipt:/).innerText(),/\$15\.00/);
  await say('Actually, remove the cilantro and make it pickup');await say('Keep everything under $20');
  await select(['Fresh lime','Water case 24 pack']);assert.match(await page.getByText(/Current provider receipt:/).innerText(),/\$13\.00/);
  assert.match(await page.getByText(/Fulfillment: pickup/).innerText(),/Budget: \$20\.00/);
  const calls=await page.evaluate(()=>window.fixtureCalls);assert.deepEqual(calls,[['lime:2','cil:1'],['lime:2','cil:1','water:1'],['lime:2','water:1']]);
  await page.getByLabel('Street address',{exact:true}).fill('Other synthetic address');await page.getByText(/Current provider receipt:/).waitFor({state:'hidden'});assert.equal(await button('Approve exact quote review (no purchase)').count(),0);
  await button('Switch account').click();await page.getByText('Fulfillment: delivery · Budget: Not set').waitFor();assert.equal(await page.getByText(/Selected: 2 package/).count(),0);assert.equal(await page.getByText(/Previous basket reference:/).count(),0);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({mode:'browser card fixture; actual card, mocked provider and presentation primitives',passed:true,quoteBaskets:calls,mobileViewport:390,accountIsolation:true,addressInvalidatesQuote:true,orders:0},null,2));
 }finally{await browser?.close();server?.close();fs.rmSync(temp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
