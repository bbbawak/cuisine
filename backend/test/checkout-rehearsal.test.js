import assert from 'node:assert/strict';
import {createCheckoutRehearsal} from '../checkout-rehearsal.js';
import {createMealMeCheckoutPreview} from '../mealme-checkout-preview.js';

describe('Checkout rehearsal contract: no real network or payment',()=>{
  const actorId='synthetic-owner',basket={restaurantId:'fixture-store',fulfillment:'delivery',recipient:{name:'Fixture',phone:'2025550100'},address:{line1:'Fixture address',city:'Test City',state:'GA',postalCode:'30303'},items:[{id:'fixture-meal',quantity:2,optionIds:[]}]};
  let controller,review,request,log,clock,result,release;
  beforeEach(async()=>{
    log=[];clock=Date.now();result='accepted';
    const preview=createMealMeCheckoutPreview({env:{MEALME_API_KEY:'fixture-key',MEALME_DISCOVERY_API:'v2',MEALME_CHECKOUT_PREVIEW_ENABLED:'1'},consumeLimit:async()=>true,fetcher:async(url,opt)=>{
      const path=new URL(url).pathname;
      log.push(opt.method+' '+path);
      assert.ok(['/api/v2/account','/api/v2/orders/quote'].includes(path),'No real order path');
      return new Response(JSON.stringify({data:path.endsWith('/account')?{apiCallsFree:true}:{quoteId:'fixture-quote',checkoutUsageCredits:0,quote:{totalCents:1397,currency:'usd',expiresAt:new Date(clock+60_000).toISOString()}}}),{headers:{'content-type':'application/json'}});
    }});
    const q=await preview('quote',{actorId,body:basket});
    assert.equal(q.status,200);assert.equal(q.body.orderPlacementEnabled,false);
    controller=createCheckoutRehearsal({mode:'simulation',now:()=>clock,provider:{mode:'simulation',place:async payload=>{assert.equal(payload.simulation,true);log.push('SIM place');if(result==='hold')await new Promise(resolve=>{release=resolve;});if(result==='error')throw Error('sim timeout');return {status:result,id:'fixture-order'};},track:async()=>{log.push('SIM track');return {status:'accepted'};},cancel:async()=>{log.push('SIM cancel');return {status:'cancelled'};}}});
    review=controller.bindQuote({actorId,basket,quote:q.body});
    request={actorId,basket,reviewId:review.body.reviewId,confirmSimulation:true,maxTotalCents:1397,idempotencyKey:'fixture-idempotency-0001'};
  });
  it('binds quote, requires confirmation, returns simulated receipt, tracks and cancels idempotently',async()=>{
    assert.equal((await controller.confirm({...request,confirmSimulation:false})).status,400);
    const r=await controller.confirm(request);assert.equal(r.status,201);assert.equal(r.body.simulation,true);assert.equal(r.body.status,'accepted');
    const replay=await controller.confirm(request);assert.deepEqual(replay.body,r.body);
    const p={actorId,receiptId:r.body.receiptId,confirmSimulation:true};
    assert.equal((await controller.track(p)).body.status,'accepted');
    assert.equal((await controller.cancel(p)).body.status,'cancelled');
    assert.equal((await controller.cancel(p)).body.status,'cancelled');
    assert.deepEqual(log,['GET /api/v2/account','POST /api/v2/orders/quote','SIM place','SIM track','SIM cancel']);
  });
  it('denies changed basket/address, amount, anonymous and foreign user, expiry',async()=>{
    for(const x of [{basket:{...basket,items:[{id:'other',quantity:1}]}},{basket:{...basket,address:{...basket.address,city:'Changed'}}},{maxTotalCents:1300}])assert.equal((await controller.confirm({...request,...x})).status,409);
    assert.equal((await controller.confirm({...request,actorId:'other'})).status,404);
    assert.equal((await controller.confirm({...request,actorId:null})).status,401);
    clock+=60001;assert.equal((await controller.confirm(request)).status,409);
    assert.equal(log.length,2);
  });
  it('reserves before provider call, retries do not submit a duplicate, foreign receipt is denied',async()=>{
    result='hold';const pending=controller.confirm(request);assert.equal((await controller.confirm(request)).status,202);
    assert.equal((await controller.confirm({...request,idempotencyKey:'fixture-idempotency-0002'})).status,409);
    result='accepted';release();const receipt=await pending;
    assert.equal(receipt.status,201);
    assert.equal((await controller.track({actorId:'other',receiptId:receipt.body.receiptId})).status,404);
    assert.equal((await controller.cancel({actorId:'other',receiptId:receipt.body.receiptId,confirmSimulation:true})).status,404);
    assert.equal(log.filter(x=>x==='SIM place').length,1);
  });
  it('provider failure is unknown; no resend even with a new key',async()=>{
    result='error';assert.equal((await controller.confirm(request)).status,503);
    assert.equal((await controller.confirm(request)).body.status,'unknown');
    assert.equal((await controller.confirm({...request,idempotencyKey:'fixture-idempotency-0002'})).status,409);
    assert.equal(log.filter(x=>x==='SIM place').length,1);
  });
  it('provider rejection stays rejected on replay and cannot be cancelled',async()=>{
    result='rejected';const r=await controller.confirm(request);assert.equal(r.status,422);
    assert.equal((await controller.confirm(request)).status,422);
    assert.equal((await controller.cancel({actorId,receiptId:r.body.receiptId,confirmSimulation:true})).status,409);
    assert.equal(log.filter(x=>x==='SIM place').length,1);
  });
  it('cannot instantiate against a real provider or production mode',()=>{
    assert.throws(()=>createCheckoutRehearsal({mode:'production',provider:{mode:'simulation'}}));
    assert.throws(()=>createCheckoutRehearsal({mode:'simulation',provider:{mode:'live'}}));
  });
});
