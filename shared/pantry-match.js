// Conservative, deterministic quantity matching shared by discovery and recipe preparation.
const aliases={pcs:'piece',pc:'piece',pieces:'piece',grams:'g',gram:'g',kilograms:'kg',kilogram:'kg',cups:'cup',tablespoon:'tbsp',tablespoons:'tbsp',teaspoon:'tsp',teaspoons:'tsp',milliliters:'ml',liters:'l',litres:'l',cloves:'clove',cans:'can',ounces:'oz',pounds:'lb'};
const units={piece:['count',1],g:['mass',1],kg:['mass',1000],oz:['mass',28.349523125],lb:['mass',453.59237],ml:['metric-volume',1],l:['metric-volume',1000],tsp:['spoon-volume',1],tbsp:['spoon-volume',3],cup:['cup',1],clove:['clove',1]};
const staples=new Set(['salt','water','oil','vegetable oil','cooking oil']);
export function foodKey(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w&&!['fresh','chopped','sliced','whole'].includes(w)).map(w=>({eggs:'egg',tomatoes:'tomato',potatoes:'potato',onions:'onion',carrots:'carrot',bananas:'banana',cloves:'clove',beans:'bean',peas:'pea'}[w]||w)).join(' ');}
export function parseQuantity(value){const t=String(value??'').trim().replace(/½/g,' 1/2').replace(/¼/g,' 1/4').replace(/¾/g,' 3/4').trim();let m;if((m=t.match(/^(\d+)\s+(\d+)\/(\d+)$/)))return Number(m[3])?Number(m[1])+Number(m[2])/Number(m[3]):NaN;if((m=t.match(/^(\d+)\/(\d+)$/)))return Number(m[2])?Number(m[1])/Number(m[2]):NaN;return /^\d+(?:\.\d+)?$/.test(t)?Number(t):NaN;}
function unit(value){const key=String(value||'').trim().toLowerCase();return aliases[key]||key;}
const tidy=n=>String(Number(Number(n).toPrecision(8)));
export function pantryCheck(inventory){if(!Array.isArray(inventory))return 'unchecked';return inventory.length?'checked':'unset';}
export function pantryReadiness(recipe,inventory=[],options={}){
 const factor=options.servings?Number(options.servings)/Number(recipe.servings):1;
 const today=options.today||new Date().toISOString().slice(0,10);
 const pools=new Map(),unverified=new Set();
 for(const row of inventory){const key=foodKey(row.name),u=unit(row.unit),q=parseQuantity(row.amount);if(!key)continue;if(row.uncertain||!units[u]||!Number.isFinite(q)||q<0||row.expires&&(!/^\d{4}-\d{2}-\d{2}$/.test(String(row.expires))||!Number.isFinite(Date.parse(String(row.expires)))||String(row.expires).slice(0,10)<today)){unverified.add(key);continue;}const pool=`${key}::${units[u][0]}`;pools.set(pool,(pools.get(pool)||0)+q*units[u][1]);}
 const required=new Map();
 for(const ingredient of recipe.ingredients||[]){if(ingredient.optional)continue;const key=foodKey(ingredient.name),u=unit(ingredient.unit),q=parseQuantity(ingredient.amount);const family=units[u]?.[0]||`unknown:${u}`;const id=`${key}::${family}`;const old=required.get(id);const amount=Number.isFinite(q)&&q>0&&Number.isFinite(factor)&&factor>0&&units[u]?q*factor*units[u][1]:NaN;if(old){old.amount+=amount;}else required.set(id,{...ingredient,key,unit:u,amount,id});}
 const lines=[],assumed=[];let matched=0;
 for(const need of required.values()){
  if(options.assumeStaples&&staples.has(need.key)){assumed.push(need.name);continue;}
  const family=units[need.unit],have=pools.get(need.id)||0;
  const named=inventory.some(row=>foodKey(row.name)===need.key);
  let state,amount;
  if(!Number.isFinite(need.amount)||unverified.has(need.key)||(named&&!pools.has(need.id))){state='unknown';amount=null;}
  else{amount=Math.max(0,(need.amount-have)/(family?.[1]||1));state=amount<=1e-9?'available':'missing';if(have>0)matched++;}
  if(state==='available')pools.set(need.id,Math.max(0,have-need.amount));
  lines.push({name:need.name,unit:need.unit,amount,state,required:Number.isFinite(need.amount)&&family?need.amount/family[1]:null,text:state==='available'?`${need.name}: enough`:state==='unknown'?`Check quantity: ${need.name}`:`${need.name}: ${tidy(amount)}${need.unit==='piece'?'':` ${need.unit}`} more needed`.replace(/\s+/g,' ').trim()});
 }
 const missing=lines.filter(line=>line.state==='missing'),unknown=lines.filter(line=>line.state==='unknown');
 const count=missing.length+unknown.length;
 const ready=required.size>0&&count===0;
 const group=ready?'ready':count<=2?'almost':'more';
 const label=ready?(assumed.length?'Ready · staples assumed':'You have everything'):unknown.length?`Check ${unknown.length} ${unknown.length===1?'quantity':'quantities'}${missing.length?` · ${missing.length} missing`:''}`:`Missing ${missing.length} ${missing.length===1?'ingredient':'ingredients'}`;
 return {ready,group,label,missing,unknown,assumed,matched,lines,servings:Number(options.servings)||Number(recipe.servings)||null};
}
export function rankPantryRecipes(recipes,inventory,options={}){const order={ready:0,almost:1,more:2};return recipes.map(recipe=>({recipe,readiness:pantryReadiness(recipe,inventory,options)})).sort((a,b)=>order[a.readiness.group]-order[b.readiness.group]||(a.readiness.missing.length+a.readiness.unknown.length)-(b.readiness.missing.length+b.readiness.unknown.length)||b.readiness.matched-a.readiness.matched||(Number(a.recipe.minutes)||Infinity)-(Number(b.recipe.minutes)||Infinity)||a.recipe.title.localeCompare(b.recipe.title));}
export function recipeForServings(recipe,servings){const target=Number(servings),base=Number(recipe.servings);if(!(target>0&&target<=24&&base>0)||target===base)return recipe;return {...recipe,servings:target,ingredients:(recipe.ingredients||[]).map(item=>{const amount=parseQuantity(item.amount);return {...item,amount:Number.isFinite(amount)?String(Number((amount*target/base).toPrecision(8))):item.amount};})};}
