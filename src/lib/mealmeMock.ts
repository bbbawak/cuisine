// Deterministic, offline MealMe adapter contract for development only.
// No network, payment, real stores or order submission.
export type CommerceKind = 'grocery' | 'restaurant';
export type Fulfillment = 'pickup' | 'delivery';
export type MockProduct = { id: string; name: string; size: string; cents: number; keywords: string };
export type MockStore = { id: string; name: string; kind: CommerceKind; products: MockProduct[] };
export type CartLine = { productId: string; quantity: number };
const groceries: MockProduct[] = [
  {id:'milk',name:'Whole milk',size:'1 gallon',cents:399,keywords:'milk dairy'},
  {id:'eggs',name:'Large eggs',size:'12 count',cents:329,keywords:'egg eggs'},
  {id:'chicken',name:'Chicken breast',size:'1 lb',cents:549,keywords:'chicken poultry'},
  {id:'rice',name:'Jasmine rice',size:'2 lb bag',cents:479,keywords:'rice grain'},
  {id:'tomatoes',name:'Tomatoes',size:'1 lb',cents:249,keywords:'tomato tomatoes'},
  {id:'pasta',name:'Fettuccine',size:'1 lb box',cents:199,keywords:'pasta noodles fettuccine'},
  {id:'cream',name:'Heavy cream',size:'1 pint',cents:349,keywords:'cream dairy'},
  {id:'garlic',name:'Garlic',size:'1 bulb',cents:79,keywords:'garlic'},
];
const restaurants: MockStore[] = [
  {id:'demo-table',name:'The Sample Table',kind:'restaurant',products:[
    {id:'salmon',name:'Herb salmon bowl',size:'1 entrée',cents:1899,keywords:'salmon seafood mediterranean'},
    {id:'pasta-dish',name:'Mushroom pasta',size:'1 entrée',cents:1599,keywords:'pasta italian vegetarian'},
  ]},
  {id:'demo-kitchen',name:'Demo Spice Kitchen',kind:'restaurant',products:[
    {id:'jollof',name:'Jollof rice and chicken',size:'1 entrée',cents:1499,keywords:'african jollof chicken rice'},
    {id:'stew',name:'Vegetable stew',size:'1 entrée',cents:1299,keywords:'african vegetarian stew'},
  ]},
];
const stores: MockStore[] = [
  {id:'demo-market',name:'Sample Market',kind:'grocery',products:groceries},
  {id:'demo-pantry',name:'Demo Pantry',kind:'grocery',products:groceries.map((p,i)=>({...p,cents:p.cents+(i%2===0?-35:45)}))},
  ...restaurants,
];
export const dollars = (cents: number) => '$'+(cents/100).toFixed(2);
export function mockSearch(kind: CommerceKind, query = ''): MockStore[] {
  const q=query.trim().toLowerCase();
  return stores.filter(s=>s.kind===kind).map(s=>({...s,products:s.products.filter(p=>!q || (s.name+' '+p.name+' '+p.keywords).toLowerCase().includes(q)).map(p=>({...p}))})).filter(s=>s.products.length);
}
export function mockQuote(storeId: string, items: CartLine[], fulfillment: Fulfillment) {
  const store=stores.find(s=>s.id===storeId);
  if(!store || !['pickup','delivery'].includes(fulfillment) || !Array.isArray(items) || items.length>50) throw Error('Invalid demo cart.');
  const seen=new Set<string>();
  const lines=items.map(line=>{
    const p=store.products.find(product=>product.id===line.productId);
    if(!p||seen.has(line.productId)||!Number.isSafeInteger(line.quantity)||line.quantity<1||line.quantity>99) throw Error('Invalid demo cart item.');
    seen.add(line.productId);
    return {...p,quantity:line.quantity,totalCents:p.cents*line.quantity};
  });
  const subtotalCents=lines.reduce((sum,line)=>sum+line.totalCents,0);
  const deliveryCents=lines.length&&fulfillment==='delivery'?399:0;
  const taxCents=Math.round(subtotalCents*0.07);
  return {mode:'mock' as const,storeId,storeName:store.name,fulfillment,lines,subtotalCents,deliveryCents,taxCents,totalCents:subtotalCents+deliveryCents+taxCents};
}
export function mockCheckout(storeId:string,items:CartLine[],fulfillment:Fulfillment,confirmed:boolean) {
  if(confirmed!==true || !items.length) throw Error('Review and confirm a non-empty demo cart.');
  const quote=mockQuote(storeId,items,fulfillment);
  return {...quote,status:'simulated' as const,charged:false,orderPlaced:false,id:'demo-'+Date.now().toString(36)};
}
