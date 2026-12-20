// Explicit opt-in sandbox. No MealMe credentials, external calls, payment, or real order.
const catalog = { chicken: 699, rice: 349, eggs: 399, milk: 359, tomatoes: 299, onion: 149, bread: 329, pasta: 219, apple: 129, lettuce: 249 };
const stores = [{id:'market-a',name:'Demo Market',multiplier:1},{id:'market-b',name:'Demo Grocer',multiplier:1.12}];
const fail = (message, status=400) => Object.assign(new Error(message),{status});
export function mockEnabled(env=process.env) { return env.MEALME_MODE === 'mock'; }
export function mockQuote(items) {
  if (!Array.isArray(items) || !items.length || items.length>50) throw fail('Choose between 1 and 50 grocery items.');
  const names = items.map(item=>{
    if (typeof item?.name!=='string'||!item.name.trim()||item.name.length>120) throw fail('Invalid grocery item.');
    return item.name.trim();
  });
  return {provider:'MealMe mock',simulated:true,currency:'USD',basis:'One example retail package per grocery line; requested weights are not priced.',stores:stores.map(store=>{
    const lines=names.map(name=>{
      const key=Object.keys(catalog).find(key=>name.toLowerCase().split(/[^a-z]+/).some(word=>word===key||word===key+'s'));
      return {name,priceCents:key?Math.round(catalog[key]*store.multiplier):null};
    });
    return {id:store.id,name:store.name,lines,subtotalCents:lines.reduce((sum,line)=>sum+(line.priceCents??0),0),complete:lines.every(line=>line.priceCents!==null)};
  })};
}
export function mockCheckout({items,storeId,confirmed}={}) {
  if (confirmed!==true) throw fail('Confirm the simulation first.');
  const store=mockQuote(items).stores.find(store=>store.id===storeId);
  if (!store || !store.complete) throw fail('Select a store with a complete demo quote.');
  return {provider:'MealMe mock',simulated:true,charged:false,ordered:false,status:'simulation-complete',storeId,subtotalCents:store.subtotalCents};
}
export function mockRestaurants({query,area}) {
  if (typeof area!=='string'||!area.trim()||area.length>80||typeof query!=='string'||query.length>120) throw fail('Enter a city or ZIP code and optional cuisine.');
  return {provider:'MealMe mock',simulated:true,restaurants:[{id:'demo-1',name:'Demo '+(query.trim()||'Bistro'),address:'Simulated location · '+area.trim()},{id:'demo-2',name:'Demo Kitchen',address:'Simulated location · '+area.trim()}]};
}
