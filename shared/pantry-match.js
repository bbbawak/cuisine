// Conservative, deterministic quantity matching shared by discovery and recipe preparation.
import { scaleStepText } from './step-text.js';
const aliases={'fl oz':'floz','fluid ounce':'floz','fluid ounces':'floz',milliliter:'ml',millilitre:'ml',millilitres:'ml',liter:'l',litre:'l',pound:'lb',ounce:'oz',lbs:'lb',pcs:'piece',pc:'piece',pieces:'piece',grams:'g',gram:'g',kilograms:'kg',kilogram:'kg',cups:'cup',tablespoon:'tbsp',tablespoons:'tbsp',teaspoon:'tsp',teaspoons:'tsp',milliliters:'ml',liters:'l',litres:'l',cloves:'clove',cans:'can',ounces:'oz',pounds:'lb'};
// Spoons, cups and metric volumes share one family in millilitres, so 3 tbsp of oil compares with 1 l.
const units={floz:['volume',29.5735295625],piece:['count',1],g:['mass',1],kg:['mass',1000],oz:['mass',28.349523125],lb:['mass',453.59237],ml:['volume',1],l:['volume',1000],tsp:['volume',4.92892],tbsp:['volume',14.7868],cup:['volume',236.588],clove:['clove',1]};
// Grams per millilitre for dry and liquid staples that recipes measure by volume and kitchens store by weight.
// Legacy approximate bulk densities (g/mL), not verified product measurements.
// Never present a volume-to-mass conversion using these as an exact weighed amount.
const density={rice:0.78,flour:0.53,sugar:0.85,salt:1.2,oil:0.92,butter:0.96,water:1,stock:1,broth:1,milk:1.03,oat:0.38,lentil:0.8,bean:0.76,pea:0.76,couscous:0.73,quinoa:0.72,semolina:0.7,garri:0.6,honey:1.42,yogurt:1.03,cornmeal:0.6};
const staples=new Set(['salt','water','oil','vegetable oil','cooking oil']);
export function foodKey(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w&&!['fresh','chopped','sliced','whole'].includes(w)).map(w=>({eggs:'egg',tomatoes:'tomato',potatoes:'potato',onions:'onion',carrots:'carrot',bananas:'banana',cloves:'clove',beans:'bean',peas:'pea',peanuts:'peanut'}[w]||w)).join(' ');}
// Words that describe a cut, size, colour or preparation without making it a different food. "Spring",
// "sweet", "paste", "stock" and "noodles" are absent on purpose: spring onion, sweet potato, tomato paste,
// chicken stock and rice noodles are not the onion, potato, tomato, chicken or rice in a pantry.
const describing=new Set(['baby','boneless','skinless','skin','bone','in','on','large','small','medium','extra','virgin','ripe','long','short','grain','white','yellow','red','green','brown','raw','uncooked','dried','dry','frozen','canned','tinned','organic','plain','unsalted','salted','low','sodium','reduced','fat','free','range','lean','thigh','breast','drumstick','leg','wing','fillet','piece','leaf','clove','basmati','jasmine','parboiled','all','purpose','plum','cherry','roma','ground','minced','diced','grated','peeled','roasted','toasted','olive','vegetable','sunflower','canola','cooking','neutral','of','a','the','for','to','taste','about','or','and','smoked']);
const stem=w=>w.length>4&&w.endsWith('oes')?w.slice(0,-2):w.length>3&&w.endsWith('ies')?`${w.slice(0,-3)}y`:w.length>3&&w.endsWith('s')&&!/(ss|us|is)$/.test(w)?w.slice(0,-1):w;
const equivalentNames={'coriander leaves':'cilantro','fresh coriander':'cilantro','coriander leaf':'cilantro','aubergine':'eggplant','courgette':'zucchini','garbanzo bean':'chickpea','garbanzo beans':'chickpea','groundnut':'peanut','groundnuts':'peanut','scallion':'spring onion','scallions':'spring onion'};
const tokens=value=>{const raw=String(value||'').toLowerCase().trim();const key=foodKey(equivalentNames[raw]||value);return key.split(' ').filter(Boolean).map(stem);};
// The same food when one name is the other plus describing words: "Chicken" and "boneless skinless chicken
// thighs", "Spinach" and "baby spinach", "Rice" and "long-grain white rice". Never "Chicken" and "chicken stock".
export function sameFood(a,b){
 const form=value=>{const words=String(value||'').toLowerCase().split(/[^a-z]+/);return words.some(word=>['cooked','boiled','precooked'].includes(word))?'cooked':words.some(word=>['dried','dry'].includes(word))?'dried':words.includes('fresh')?'fresh':words.some(word=>['canned','tinned'].includes(word))?'canned':words.includes('frozen')?'frozen':'';};
 const aForm=form(a),bForm=form(b);if(aForm&&bForm&&aForm!==bForm)return false;
 if(aForm!==bForm&&[aForm,bForm].some(f=>['cooked','canned','frozen'].includes(f)))return false;
 const x=tokens(a),y=tokens(b);if(!x.length||!y.length)return false;const [small,large]=x.length<=y.length?[x,y]:[y,x];const core=small.filter(w=>!describing.has(w));if(!core.length||!core.every(w=>large.includes(w)))return false;return large.every(w=>small.includes(w)||describing.has(w));}
// One comparable amount: grams for foods with a known density, else the unit's own family.
export function baseAmount(amount,unitName,name){const u=unit(unitName),q=typeof amount==='number'?amount:parseQuantity(amount);if(!units[u]||!Number.isFinite(q)||q<0)return null;const [family,factor]=units[u];const head=tokens(name).at(-1);const grams=/\b(?:cooked|boiled|precooked|canned|tinned|frozen|packed|melted)\b/i.test(String(name))?undefined:density[head];if(grams&&(family==='volume'||family==='mass'))return {family:'mass',value:q*factor*(family==='volume'?grams:1)};return {family,value:q*factor};}
// Converts an amount between units for the same food, through density where weight meets volume.
export function convertAmount(amount,fromUnit,toUnit,name){const from=baseAmount(amount,fromUnit,name),to=baseAmount(1,toUnit,name);if(!from||!to||from.family!==to.family||!to.value)return null;return from.value/to.value;}
// NIST customary unit conversion: https://www.nist.gov/pml/owm/metric-si/unit-conversion/approximate-conversions-us-customary-measures-metric
export function conversionDetails(amount,fromUnit,toUnit,name){
 const value=convertAmount(amount,fromUnit,toUnit,name);
 if(value===null)return null;
 const from=units[unit(fromUnit)]?.[0],to=units[unit(toUnit)]?.[0];
 const estimated=from!==to;
 return {value,estimated,source:estimated?'Legacy approximate bulk density; verify with weight or product label.':'NIST customary-to-metric unit conversion; assumes US cup/spoon sizes.'};
}
export function parseQuantity(value){const t=String(value??'').trim().replace(/[¼½¾⅓⅔⅛⅜⅝⅞]/g,char=>' '+({'¼':'1/4','½':'1/2','¾':'3/4','⅓':'1/3','⅔':'2/3','⅛':'1/8','⅜':'3/8','⅝':'5/8','⅞':'7/8'}[char])).trim();let m;if((m=t.match(/^(\d+)\s+(\d+)\/(\d+)$/)))return Number(m[3])?Number(m[1])+Number(m[2])/Number(m[3]):NaN;if((m=t.match(/^(\d+)\/(\d+)$/)))return Number(m[2])?Number(m[1])/Number(m[2]):NaN;return /^\d+(?:\.\d+)?$/.test(t)?Number(t):NaN;}
function unit(value){const key=String(value||'').trim().toLowerCase();return aliases[key]||key;}
// Amounts read like a kitchen: 0.5 and 2.25 stay, 1.3333333 becomes "1 1/3", 0.66666667 becomes "2/3", and long decimals round to two places.
const FRACTIONS=[[1/8,'1/8'],[1/4,'1/4'],[1/3,'1/3'],[3/8,'3/8'],[1/2,'1/2'],[5/8,'5/8'],[2/3,'2/3'],[3/4,'3/4'],[7/8,'7/8']];
const tidy=n=>{const v=Number(n);if(!Number.isFinite(v))return String(n);const plain=String(Number(v.toPrecision(8)));if(plain.length<=4||v>=10)return v>=10?String(Math.round(v*10)/10):plain;const whole=Math.floor(v+1e-6),rest=v-whole;const near=FRACTIONS.find(([value])=>Math.abs(value-rest)<0.01);if(near)return whole?`${whole} ${near[1]}`:near[1];if(rest<0.01)return String(whole);if(1-rest<0.01)return String(whole+1);return String(Math.round(v*100)/100);};
export function validStockExpiry(value,today=new Date().toISOString().slice(0,10)){if(!value)return true;const date=String(value);return /^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date&&date>=today;}
export function pantryCheck(inventory){if(!Array.isArray(inventory))return 'unchecked';return inventory.length?'checked':'unset';}
export function pantryReadiness(recipe,inventory=[],options={}){
 const factor=options.servings?Number(options.servings)/Number(recipe.servings):1;
 const today=options.today||new Date().toISOString().slice(0,10);
 // Keep each physical batch separate. A broad name may draw on multiple matching
 // batches, but a later requirement cannot use stock already reserved by an earlier one.
 const pools=(inventory||[]).map(row=>({row,left:parseQuantity(row.amount)}));
 const required=new Map();
 for(const ingredient of recipe.ingredients||[]){
  if(ingredient.optional||(foodKey(ingredient.name)==='water'&&/^tap water\b/i.test(ingredient.note||'')))continue;
  const key=foodKey(ingredient.name),u=unit(ingredient.unit),q=parseQuantity(ingredient.amount);
  const base=Number.isFinite(q)&&q>0&&Number.isFinite(factor)&&factor>0?baseAmount(q*factor,u,ingredient.name):null;
  const family=base?.family||units[u]?.[0]||`unknown:${u}`;
  const id=`${key}::${family}`,old=required.get(id);
  if(old){old.amount+=base?base.value:NaN;}else required.set(id,{...ingredient,key,unit:u,amount:base?base.value:NaN,family,id});
 }
 const lines=[],assumed=[];let matched=0;
 // Reserve more specifically identified ingredients ahead of generic ones; retain
 // the original recipe order in the output for callers and the grocery list.
 const needs=[...required.values()];
 const sorted=[...needs].sort((a,b)=>tokens(b.name).length-tokens(a.name).length);
 const results=new Map();
 for(const need of sorted){
  if(options.assumeStaples&&staples.has(need.key)){assumed.push(need.name);continue;}
  const per=baseAmount(1,need.unit,need.name)?.value||1;
  const needed=Number.isFinite(need.amount)?need.amount/per:null;
  let have=0,uncertain=false,estimated=false;
  const candidates=pools.filter(({row})=>sameFood(row.name,need.name))
   .sort((a,b)=>Number(foodKey(b.row.name)===need.key)-Number(foodKey(a.row.name)===need.key));
  if(needed!==null)for(const batch of candidates){
   const {row,left}=batch;
   if(row.uncertain||!validStockExpiry(row.expires,today)||!Number.isFinite(left)||left<0){uncertain=true;continue;}
   const conversion=conversionDetails(left,row.unit,need.unit,row.name);
   if(!conversion){uncertain=true;continue;}
   if(conversion.value<=0)continue;
   const take=Math.min(needed-have,conversion.value);
   if(take<=0)break;
   estimated=estimated||conversion.estimated;
   have+=take;
   batch.left=Math.max(0,left-take*left/conversion.value);
  }
  let state,amount;
  if(needed===null){state='unknown';amount=null;}
  else if(have+1e-9>=needed){state='available';amount=0;matched++;}
  else if(uncertain){state='unknown';amount=null;if(have>0)matched++;}
  else{state='missing';amount=Math.max(0,needed-have);if(have>0)matched++;}
  const line={name:need.name,unit:need.unit,amount,state,required:needed,estimated,text:state==='available'?`${need.name}: ${estimated?'estimated enough (verify weight)':'enough'}`:state==='unknown'?`Check quantity: ${need.name}`:`${need.name}: ${estimated?'about ':''}${tidy(amount)}${need.unit==='piece'?'':` ${need.unit}`} more needed`.replace(/\s+/g,' ').trim()};
  results.set(need.id,line);
 }
 for(const need of needs)if(results.has(need.id))lines.push(results.get(need.id));
 const missing=lines.filter(line=>line.state==='missing'),unknown=lines.filter(line=>line.state==='unknown');
 const count=missing.length+unknown.length;
 const ready=required.size>0&&count===0;
 const group=ready?'ready':missing.length<=2?'almost':'more';
 const join=(names)=>names.length<=1?names[0]||'':names.length===2?`${names[0]} and ${names[1]}`:`${names.slice(0,-1).join(', ')}, and ${names.at(-1)}`;
 const have=lines.filter(line=>line.state==='available').map(line=>line.name);
 const checks=unknown.map(line=>line.required==null?line.name:`${tidy(line.required)}${line.unit==='piece'?'':` ${line.unit}`} ${line.name}`.replace(/\s+/g,' ').trim());
 const size=Number(options.servings)||Number(recipe.servings)||null;
 const bits=[];
 if(have.length)bits.push(`You have ${join(have)}.`);
 if(lines.some(line=>line.estimated))bits.push('Some mass-to-volume quantities use estimated density; verify the actual weight before shopping or cooking.');
 if(missing.length)bits.push(`Add ${join(missing.map(line=>line.name))}.`);
 if(checks.length)bits.push(`Check that you have ${join(checks)}${size?` for ${size} ${size===1?'serving':'servings'}`:''}.`);
 if(assumed.length)bits.push('Salt, oil, and water are assumed.');
 const label=bits.join(' ')||(ready?'You have everything for this recipe.':'This recipe lists no ingredients to compare.');
 return {ready,group,label,missing,unknown,assumed,matched,lines,servings:Number(options.servings)||Number(recipe.servings)||null};
}
// A dish built on eggs, rice, or egusi is not "almost ready" when that food is missing.
const DEFINING = /\b(?:chicken|beef|pork|lamb|goat|mutton|turkey|duck|fish|salmon|tuna|cod|tilapia|shrimps?|prawns?|eggs?|tofu|sausages?|bacon|ham|steak|rice|pasta|spaghetti|noodles?|bread|buns?|tortillas?|cheese|mozzarella|cheddar|egusi|palm nut)\b/i;
export function journeyGroup(readiness = {}) {
  const missing = readiness.missing || [];
  const unknown = readiness.unknown || [];
  if (readiness.ready && !unknown.length) return 'cook';
  if (missing.some((line) => DEFINING.test(String(line.name || ''))) || missing.length >= 3) return 'more';
  if (!missing.length && unknown.length) return 'check';
  if (missing.length >= 1 && missing.length <= 2) return 'almost';
  if (unknown.length) return 'check';
  return 'more';
}
export function rankPantryRecipes(recipes,inventory,options={}){const order={ready:0,almost:1,more:2};const have=(r)=>r.lines.filter(line=>line.state!=='missing').length;return recipes.map(recipe=>({recipe,readiness:pantryReadiness(recipe,inventory,options)})).filter(item=>!(inventory||[]).length||options.includeUnrelated||item.readiness.matched>0||item.readiness.lines.some(line=>line.state!=='missing'&&!(item.readiness.assumed||[]).includes(line.name))).sort((a,b)=>order[a.readiness.group]-order[b.readiness.group]||a.readiness.missing.length-b.readiness.missing.length||have(b.readiness)-have(a.readiness)||a.readiness.unknown.length-b.readiness.unknown.length||(Number(a.recipe.minutes)||Infinity)-(Number(b.recipe.minutes)||Infinity)||a.recipe.title.localeCompare(b.recipe.title));}
export function recipeForServings(recipe,servings){const target=Number(servings),base=Number(recipe.servings);if(!(target>0&&target<=24&&base>0)||target===base)return recipe;const scale=(value)=>{const amount=parseQuantity(value);return Number.isFinite(amount)?String(Number((amount*target/base).toPrecision(8))):value;};return {...recipe,servings:target,steps:(recipe.steps||[]).map(step=>typeof step==='string'?scaleStepText(step,recipe.ingredients||[],target/base):step),stepsScaled:true,...(Array.isArray(recipe.stepUses)?{stepUses:recipe.stepUses.map(step=>(step||[]).map(use=>use.amount!==undefined&&use.amount!==''?{...use,amount:scale(use.amount)}:use))}:{}),ingredients:(recipe.ingredients||[]).map(item=>{const amount=parseQuantity(item.amount);return {...item,amount:Number.isFinite(amount)?String(Number((amount*target/base).toPrecision(8))):item.amount};})};}
