import assert from 'node:assert/strict';
import { createMealMeCheckoutPreview } from '../mealme-checkout-preview.js';

describe('MealMe checkout preview (mocked API only)', () => {
  const env={MEALME_API_KEY:'fixture-key',MEALME_CHECKOUT_PREVIEW_ENABLED:'1',MEALME_DISCOVERY_API:'v2'};
  const basket={restaurantId:'fixture-store',fulfillment:'pickup',recipient:{name:'Test',phone:'2025550100'},address:{line1:'Synthetic address',city:'Test City',state:'GA',postalCode:'30303'},items:[{id:'item',quantity:2,optionIds:[]}]};
  it('does not use a provider for disabled feature or invalid/anonymous quote',async()=>{
    const f=createMealMeCheckoutPreview({env:{},fetcher:()=>assert.fail('network')});
    assert.equal((await f('quote',{actorId:'user',body:basket})).status,503);
    const g=createMealMeCheckoutPreview({env,fetcher:()=>assert.fail('network')});
    assert.equal((await g('quote',{body:basket})).status,401);
    assert.equal((await g('quote',{actorId:'user',body:{...basket,items:[]}})).status,400);
    assert.equal((await g('place',{actorId:'user',body:basket})).status,404);
  });
  it('quotes a validated basket but cannot place an order',async()=>{
    const calls=[];
    const f=createMealMeCheckoutPreview({env,consumeLimit:async()=>true,fetcher:async(url,opt)=>{
      calls.push(String(url));
      let data={apiCallsFree:true};
      if(String(url).endsWith('/orders/quote')){const b=JSON.parse(opt.body);assert.equal(b.fulfillmentType,'pickup');assert.equal(b.items[0].quantity,2);assert.notEqual(b.externalCustomerId,'user');assert.equal(b.confirmRealOrder,undefined);data={quoteId:'fixture-quote',restaurantName:'Fixture Market',service:{name:'Fixture order service'},checkoutUsageCredits:0,quote:{totalCents:1234,currency:'usd',expiresAt:'2099-01-01T00:00:00Z'}};}
      return new Response(JSON.stringify({data}),{headers:{'content-type':'application/json'}});
    }});
    const r=await f('quote',{actorId:'user',body:basket});
    assert.equal(r.status,200);assert.equal(r.body.totalCents,1234);assert.equal(r.body.orderPlacementEnabled,false);assert.deepEqual(r.body.provenance,{checkoutChannel:'MealMe',merchant:'Fixture Market',orderService:'Fixture order service',deliveryProvider:null,eta:null});assert.deepEqual(r.body.fulfillmentEvidence,{etaMinutes:null,weightGrams:null,sameTrip:null});
    assert.deepEqual(calls,['https://api.mealme.ai/api/v2/account','https://api.mealme.ai/api/v2/orders/quote']);
  });
  it('shows a live-account quote (realOrder:true) as a preview, but refuses any response carrying an order',async()=>{
    const quote={quoteId:'live-quote',realOrder:true,restaurantName:'Fixture Market',quote:{totalCents:1794,subtotalCents:1199,taxCents:147,currency:'usd',expiresAt:'2099-01-01T00:00:00Z'}};
    const run=extra=>createMealMeCheckoutPreview({env,consumeLimit:async()=>true,fetcher:async(url,opt)=>{
      if(String(url).endsWith('/orders/quote'))assert.equal(JSON.parse(opt.body).confirmRealOrder,undefined);
      const data=String(url).endsWith('/account')?{apiCallsFree:true}:{...quote,...extra};
      return new Response(JSON.stringify({data}),{headers:{'content-type':'application/json'}});
    }})('quote',{actorId:'user',body:basket});
    const live=await run({});
    assert.equal(live.status,200);assert.equal(live.body.totalCents,1794);assert.equal(live.body.liveQuote,true);assert.equal(live.body.orderPlacementEnabled,false);
    assert.equal((await run({orderId:'placed-1'})).status,503);
    assert.equal((await run({order:{id:'placed-1'}})).status,503);
  });
  it('classifies timeout as unknown availability, not an empty menu',async()=>{
    const f=createMealMeCheckoutPreview({env,consumeLimit:async()=>true,fetcher:async()=>{throw new DOMException('Timeout','TimeoutError')}});
    const r=await f('menu',{actorId:'fixture',body:{restaurantId:'fixture',fulfillment:'delivery',zipCode:'30303',latitude:33,longitude:-84,query:'cilantro'}});
    assert.equal(r.status,504);assert.match(r.body.error,/Availability is unknown/);
  });
  it('refuses paid lookups before reaching menu or quote',async()=>{
    let calls=0;
    const f=createMealMeCheckoutPreview({env,consumeLimit:async()=>true,fetcher:async()=>{calls++;return new Response(JSON.stringify({data:{apiCallsFree:false}}),{headers:{'content-type':'application/json'}})}});
    assert.equal((await f('quote',{actorId:'user',body:basket})).status,503);assert.equal(calls,1);
  });
  it('returns only priced menu rows and marks required options',async()=>{
    const f=createMealMeCheckoutPreview({env,consumeLimit:async()=>true,fetcher:async(url)=>{
      const u=new URL(url);const data=u.pathname.endsWith('/account')?{apiCallsFree:true}:{orderable:true,items:[{id:'one',name:'Rice',priceCents:999,groups:[]},{id:'two',name:'Meal',priceCents:300,groups:[{min:1}]}]};
      if(u.pathname.endsWith('/menu'))assert.equal(u.searchParams.get('fulfillment'),'delivery');
      return new Response(JSON.stringify({data}),{headers:{'content-type':'application/json'}});
    }});
    const r=await f('menu',{actorId:'user',body:{restaurantId:'fixture',fulfillment:'delivery',zipCode:'30303',latitude:33,longitude:-84,query:'rice'}});
    assert.equal(r.status,200);assert.equal(r.body.items[0].requiresOptions,false);assert.equal(r.body.items[1].requiresOptions,true);
    assert.equal(r.body.orderable,true);
  });
});

describe('MealMe menu availability boundary', () => {
  it('preserves explicit false and reports a missing orderability flag as unknown', async () => {
    for (const fixture of [undefined, false]) {
      const run=createMealMeCheckoutPreview({
        env:{MEALME_API_KEY:'fixture-key',MEALME_CHECKOUT_PREVIEW_ENABLED:'1',MEALME_DISCOVERY_API:'v2'},
        consumeLimit:async()=>true,
        fetcher:async(url)=>new Response(JSON.stringify({data:String(url).endsWith('/account')?{apiCallsFree:true}:{orderable:fixture,items:[]}}),{headers:{'content-type':'application/json'}})
      });
      const result=await run('menu',{actorId:'fixture',body:{restaurantId:'fixture',fulfillment:'delivery',zipCode:'30309',latitude:33,longitude:-84,query:''}});
      assert.equal(result.status,200);
      assert.equal(result.body.orderable,fixture??null);
    }
  });
});

describe('MealMe v2 documented menu and cost details',()=>{
 const env={MEALME_API_KEY:'fixture-key',MEALME_CHECKOUT_PREVIEW_ENABLED:'1',MEALME_DISCOVERY_API:'v2'};
 it('exposes sanitized simple modifier groups, not unsupported combos or secret text',async()=>{
  const f=createMealMeCheckoutPreview({env,consumeLimit:async()=>true,fetcher:async url=>{
   const data=String(url).endsWith('/account')?{apiCallsFree:true}:{orderable:true,items:[
    {id:'chicken',name:'Chicken pasta',priceCents:1200,groups:[{id:'mods',name:'Options',min:0,max:1,choices:[{id:'no-mushroom',name:'No mushrooms',priceCents:0}]}]},
    {id:'combo',name:'Combo',priceCents:1200,groups:[{id:'mods',name:'Options',min:0,max:1,requiredUnits:2,choices:[{id:'one',name:'One',priceCents:0}]}]},
    {id:'secret-option',name:'Other',priceCents:100,groups:[{id:'mods',name:'Options',min:0,max:1,choices:[{id:'one',name:'fixture-key',priceCents:0}]}]}
   ]};
   return new Response(JSON.stringify({data}),{headers:{'content-type':'application/json'}});
  }});
  const r=await f('menu',{actorId:'fixture',body:{restaurantId:'fixture',fulfillment:'delivery',zipCode:'30303',latitude:33,longitude:-84,query:'chicken'}});
  assert.equal(r.status,200);assert.equal(r.body.items[0].groups[0].choices[0].id,'no-mushroom');assert.equal(r.body.items[1].groups,null);assert.equal(r.body.items[2].groups,null);
 });
 it('does not fabricate omitted amounts; separates API fee from receipt',async()=>{
  const f=createMealMeCheckoutPreview({env,consumeLimit:async()=>true,fetcher:async url=>{
   const data=String(url).endsWith('/account')?{apiCallsFree:true}:{quoteId:'fixture-q',orderApiFeeCents:25,quote:{subtotalCents:1000,taxCents:50,deliveryFeeCents:100,totalCents:1150,currency:'usd',expiresAt:'2099-01-01T00:00:00Z'}};
   return new Response(JSON.stringify({data}),{headers:{'content-type':'application/json'}});
  }});
  const r=await f('quote',{actorId:'fixture',body:{restaurantId:'fixture',fulfillment:'pickup',recipient:{name:'Test',phone:'2025550100'},address:{line1:'Synthetic address',city:'Test City',state:'GA',postalCode:'30303'},items:[{id:'one',quantity:1,optionIds:[]}]}});
  assert.equal(r.status,200);assert.equal(r.body.subtotalCents,1000);assert.equal(r.body.taxCents,50);assert.equal(r.body.deliveryFeeCents,100);assert.equal(r.body.serviceFeeCents,null);assert.equal(r.body.orderApiFeeCents,25);assert.equal(r.body.totalCents,1150);
 });
});
