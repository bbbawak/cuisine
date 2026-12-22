// Controller contract for an isolated checkout rehearsal. Intentionally not
// mounted in the application, and refuses any mode other than simulation.
// Real checkout must replace the in-memory ledger with a transactional durable
// ledger, implement provider reconciliation and secure payment authorization.
import { createHash, randomUUID } from 'node:crypto';

const keyOf = (...parts) => JSON.stringify(parts);
const amount = n => Number.isSafeInteger(n) && n >= 0 && n <= 35000;
const canonical = value => Array.isArray(value) ? value.map(canonical) :
  value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(k => [k,canonical(value[k])])) : value;
const fingerprint = basket => createHash('sha256').update(JSON.stringify(canonical(basket))).digest('hex');
const response = (status, body) => ({status,body});
const denied = status => response(status,{error:status===401?'Sign in required.':'Checkout rehearsal request rejected.'});

export function createCheckoutRehearsal({mode, provider, now=Date.now}={}) {
  if(mode!=='simulation'||provider?.mode!=='simulation')throw new Error('Checkout rehearsal requires an explicit simulated provider.');
  const quotes=new Map(), intents=new Map(), orders=new Map();
  const publicReceipt=record=>({simulation:true,receiptId:record.receiptId,status:record.status,totalCents:record.totalCents,currency:'USD'});
  return {
    bindQuote({actorId,basket,quote}={}) {
      if(!actorId)return denied(401);
      if(!basket||!quote||quote.orderPlacementEnabled!==false||quote.currency!=='USD'||!amount(quote.totalCents)||!quote.quoteId||!Number.isFinite(Date.parse(quote.expiresAt))||Date.parse(quote.expiresAt)<=now())return denied(400);
      const reviewId=randomUUID();
      quotes.set(reviewId,{actorId,hash:fingerprint(basket),quoteId:quote.quoteId,totalCents:quote.totalCents,expiry:Date.parse(quote.expiresAt)});
      return response(201,{simulation:true,reviewId,totalCents:quote.totalCents,expiresAt:quote.expiresAt,currency:'USD'});
    },
    async confirm({actorId,reviewId,basket,confirmSimulation,maxTotalCents,idempotencyKey}={}) {
      if(!actorId)return denied(401);
      if(confirmSimulation!==true||!amount(maxTotalCents)||typeof idempotencyKey!=='string'||!/^[-\w]{16,100}$/.test(idempotencyKey)||!basket)return denied(400);
      const q=quotes.get(reviewId);
      if(!q||q.actorId!==actorId)return denied(404);
      const hash=fingerprint(basket);
      if(q.hash!==hash||maxTotalCents!==q.totalCents)return denied(409);
      const key=keyOf(actorId,idempotencyKey);
      const prev=intents.get(key);
      if(prev) {
        if(prev.reviewId!==reviewId||prev.hash!==hash)return denied(409);
        return response(prev.status==='pending'?202:prev.status==='unknown'?503:prev.status==='rejected'?422:200,publicReceipt(prev));
      }
      if(q.expiry<=now())return denied(409);
      if(q.intentKey)return denied(409);
      // Reserve before awaiting provider; replay never makes another placement call.
      const record={receiptId:randomUUID(),actorId,reviewId,hash,totalCents:q.totalCents,status:'pending'};
      q.intentKey=key;intents.set(key,record);orders.set(record.receiptId,record);
      try {
        const receipt=await provider.place({quoteId:q.quoteId,idempotencyKey,maxTotalCents,simulation:true});
        if(receipt?.status==='accepted'&&typeof receipt.id==='string'&&receipt.id){record.providerId=receipt.id;record.status='accepted';}
        else if(receipt?.status==='rejected')record.status='rejected';
        else record.status='unknown';
      }catch{record.status='unknown';}
      return response(record.status==='unknown'?503:record.status==='rejected'?422:201,publicReceipt(record));
    },
    async track({actorId,receiptId}={}) {
      if(!actorId)return denied(401);
      const record=orders.get(receiptId);
      if(!record||record.actorId!==actorId)return denied(404);
      if(record.status==='accepted'||record.status==='preparing'){
        try{const status=(await provider.track({id:record.providerId,simulation:true}))?.status;
          if(['accepted','preparing','delivered','cancelled'].includes(status))record.status=status;
          else return response(503,publicReceipt(record));
        }catch{return response(503,publicReceipt(record));}
      }
      return response(200,publicReceipt(record));
    },
    async cancel({actorId,receiptId,confirmSimulation}={}) {
      if(!actorId)return denied(401);
      const record=orders.get(receiptId);
      if(!record||record.actorId!==actorId)return denied(404);
      if(confirmSimulation!==true)return denied(400);
      if(record.status==='cancelled')return response(200,publicReceipt(record));
      if(record.status!=='accepted'||record.cancelling)return denied(409);
      record.cancelling=true;
      try{const result=await provider.cancel({id:record.providerId,simulation:true});if(result?.status!=='cancelled')return response(503,publicReceipt(record)); record.status='cancelled';return response(200,publicReceipt(record));}
      catch{return response(503,publicReceipt(record));}
      finally{record.cancelling=false;}
    }
  };
}
