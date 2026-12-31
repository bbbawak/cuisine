import { createHash } from 'node:crypto';
import { boundedJson, isFreeAccount } from './mealme-discovery.js';

const base = 'https://api.mealme.ai/api/v2';
const validText = (v, n) => typeof v === 'string' && v.trim().length > 0 && v.length <= n && !/[\x00-\x1f\x7f]/.test(v);
const coordinate = (v, max) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max;
const cents = v => Number.isSafeInteger(v) && v >= 0 && v <= 35000;
const mode = value => ['pickup','delivery'].includes(value);
const reply = (status, body) => ({ status, body });
const optionalCents = v => cents(v) ? v : null;
function simpleGroups(groups,key) {
  const safe = (v,n) => validText(v,n) && !v.includes(key);
  if(!Array.isArray(groups)||groups.length>20) return null;
  const ids=new Set();
  for(const g of groups) {
    if(!safe(g?.id,350)||!safe(g?.name,160)||!Number.isInteger(g.min)||!Number.isInteger(g.max)||g.min<0||g.max<g.min||g.max>40||g.requiredUnits!==undefined||!Array.isArray(g.choices)||g.choices.length>50)return null;
    for(const c of g.choices) {
      if(!safe(c?.id,350)||ids.has(c.id)||!safe(c?.name,160)||!cents(c.priceCents)||c.maxUnits!==undefined||c.groups?.length)return null;
      ids.add(c.id);
    }
  }
  return groups.map(g=>({id:g.id,name:g.name,min:g.min,max:g.max,choices:g.choices.map(c=>({id:c.id,name:c.name,priceCents:c.priceCents}))}));
}
const unavailable = () => reply(503, { error: 'MealMe checkout preview is unavailable.' });

export function createMealMeCheckoutPreview({ env = process.env, fetcher = globalThis.fetch, consumeLimit } = {}) {
  return async (kind, { actorId, body } = {}) => {
    if (!actorId) return reply(401, { error: 'Sign in to view a MealMe menu or quote.' });
    const key = env.MEALME_API_KEY?.trim();
    if (env.MEALME_CHECKOUT_PREVIEW_ENABLED !== '1' || env.MEALME_DISCOVERY_API !== 'v2' || !key || /[\x00-\x20\x7f]/.test(key)) return unavailable();
    const { restaurantId, fulfillment, zipCode, latitude, longitude, query, recipient, address, items, tipCents = 0 } = body || {};
    if (!validText(restaurantId, 350) || !mode(fulfillment)) return reply(400, { error: 'Select a store and fulfillment mode.' });
    if (kind === 'menu') {
      if (!/^\d{5}$/.test(zipCode || '') || !coordinate(latitude,90) || !coordinate(longitude,180) ||
          typeof query !== 'string' || query.length > 80) return reply(400, { error: 'Search for a store using your ZIP and choose a product.' });
    } else if (kind === 'quote') {
      if (!validText(recipient?.name,100) || !validText(recipient?.phone,30) || !validText(address?.line1,200) ||
          !validText(address?.city,80) || !/^[A-Z]{2}$/.test(address?.state || '') || !/^\d{5}$/.test(address?.postalCode || '') ||
          !cents(tipCents) || !Array.isArray(items) || items.length < 1 || items.length > 30 ||
          !items.every(i=>validText(i?.id,350) && Number.isSafeInteger(i.quantity) && i.quantity >= 1 && i.quantity <= 20 &&
            Array.isArray(i.optionIds) && i.optionIds.length <= 40 && i.optionIds.every(id=>validText(id,350)))) return reply(400, { error: 'Review your recipient, address, cart quantities and options.' });
    } else return reply(404,{error:'Unsupported operation.'});
    try {
      if (typeof consumeLimit !== 'function' || !await consumeLimit('mealme-preview:' + actorId, 12,3600) || !await consumeLimit('mealme-preview:total',60,3600)) return reply(429,{error:'Menu and quote limit reached.'});
      const signal = AbortSignal.timeout(30_000);
      const options = { headers:{ accept:'application/json', Authorization:'Bearer '+key, 'Content-Type':'application/json' }, redirect:'error', signal };
      const account = await boundedJson(await fetcher(base+'/account',{...options,method:'GET'}));
      if (!isFreeAccount(account?.data)) return reply(503,{error:'MealMe free usage is not confirmed. Paid lookups are disabled.'});
      if (kind === 'menu') {
        const url = new URL(base+'/restaurants/'+encodeURIComponent(restaurantId)+'/menu');
        url.search = new URLSearchParams({zipCode,latitude:String(latitude),longitude:String(longitude),fulfillment,query:query.trim(),limit:'20'});
        const data=(await boundedJson(await fetcher(url,{...options,method:'GET'})))?.data;
        if (!Array.isArray(data?.items)) return unavailable();
        return reply(200,{orderable:typeof data.orderable==='boolean'?data.orderable:null,items:data.items.slice(0,50).filter(i=>validText(i.id,350)&&validText(i.name,160)&&cents(i.priceCents)&&!i.id.includes(key)&&!i.name.includes(key)).map(i=>({
          id:i.id,name:i.name,priceCents:i.priceCents, // Only no-option items are supported in this initial preview.
          requiresOptions: !Array.isArray(i.groups) || i.groups.length>0,
          groups:simpleGroups(i.groups,key),
        }))});
      }
      const payload = { externalCustomerId:createHash('sha256').update(String(actorId)).digest('hex'),restaurantId,fulfillmentType:fulfillment,
        recipient:{name:recipient.name.trim(),phone:recipient.phone.trim()},deliveryAddress:{line1:address.line1.trim(),city:address.city.trim(),state:address.state,postalCode:address.postalCode},
        tipCents, items:items.map(i=>({id:i.id,quantity:i.quantity,optionIds:i.optionIds})) };
      const data=(await boundedJson(await fetcher(base+'/orders/quote',{...options,method:'POST',body:JSON.stringify(payload)})))?.data;
      const q=data?.quote;
      // A live-account quote carries realOrder:true; it is still only a quote. An orderId would mean a
      // placed order, which this preview must never produce.
      if (data?.orderId || data?.order || data?.expired===true || !validText(data?.quoteId,120) || data.quoteId.includes(key) || !q || !cents(q.totalCents) || String(q.currency).toLowerCase()!=='usd' || !Number.isFinite(Date.parse(q.expiresAt)) || Date.parse(q.expiresAt)<=Date.now()) return unavailable();
      // No real order endpoint is exposed. Production payment authorization and wallet
      // spending reconciliation must be implemented and verified before placement.
      return reply(200,{quoteId:data.quoteId,totalCents:q.totalCents,currency:'USD',expiresAt:q.expiresAt,
        subtotalCents:optionalCents(q.subtotalCents), deliveryFeeCents:optionalCents(q.deliveryFeeCents), serviceFeeCents:optionalCents(q.serviceFeeCents), taxCents:optionalCents(q.taxCents), tipCents:optionalCents(q.tipCents), orderApiFeeCents:optionalCents(data.orderApiFeeCents),
        checkoutUsageCredits:Number.isSafeInteger(data.checkoutUsageCredits)?data.checkoutUsageCredits:null, fulfillment,
        provenance:{checkoutChannel:'MealMe',merchant:validText(data.restaurantName,160)&&!data.restaurantName.includes(key)?data.restaurantName:null,
          orderService:validText(data.service?.name,100)&&!data.service.name.includes(key)?data.service.name:null,
          // Provider v2 quote schema contains no delivery-carrier identity or ETA.
          deliveryProvider:null,eta:null}, fulfillmentEvidence:{etaMinutes:null,weightGrams:null,sameTrip:null}, liveQuote:data.realOrder===true, orderPlacementEnabled:false});
    } catch(error) { return error?.name==='TimeoutError' || error?.name==='AbortError' ? reply(504,{error:'MealMe did not respond in time. Availability is unknown. Try again.'}) : unavailable(); }
  };
}
