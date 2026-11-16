import {parseQuantity} from './pantry-match.js';
const fields=['calories','protein','carbs','fat'];
// No guessed count weights or food densities. Incomplete recipes never get a partial total.
export function recipeNutrition(recipe,servings=recipe?.servings){
 const base=Number(recipe?.servings),target=Number(servings),missing=[];
 if(!Number.isInteger(base)||base<1||!Number.isInteger(target)||target<1||target>24)return {available:false,missing:['A valid serving count is needed.']};
 const totals={calories:0,protein:0,carbs:0,fat:0};
 const ingredients=(recipe?.ingredients||[]).filter(row=>!row.optional);
 if(!ingredients.length)return {available:false,missing:['No measured ingredients are available.']};
 for(const row of ingredients){
  const amount=parseQuantity(row.amount),unit=String(row.unit||'').toLowerCase().trim();
  const factor=unit==='g'||unit==='gram'||unit==='grams'?1:unit==='kg'||unit==='kilogram'||unit==='kilograms'?1000:null;
  const reference=row.composition?.per100g;
  if(!(amount>0)||factor===null||!reference||!fields.every(key=>typeof reference[key]==='number'&&Number.isFinite(reference[key])&&reference[key]>=0)){missing.push(row.name);continue;}
  for(const key of fields)totals[key]+=reference[key]*amount*factor/100*target/base;
 }
 if(missing.length)return {available:false,missing};
 const perServing=Object.fromEntries(fields.map(key=>[key,totals[key]/target]));
 return {available:true,servings:target,totals,perServing,missing:[]};
}

// A lower bound for protein and carbohydrate per serving, counted only from ingredients listed by weight (g or kg)
// that have a reference composition. Spoons, cups and counts are not guessed, so the real amount is never lower.
// "Counted" says how many non-optional ingredients went into the bound. Used by the High-protein and low-carb filters.
export function nutritionFloor(recipe){
 const servings=Number(recipe?.servings);
 if(!Number.isInteger(servings)||servings<1||servings>24)return null;
 let protein=0,carbs=0,counted=0,total=0;
 for(const row of (recipe?.ingredients||[]).filter(item=>!item.optional)){
  total+=1;
  const amount=parseQuantity(row.amount),unit=String(row.unit||'').toLowerCase().trim();
  const factor=unit==='g'||unit==='gram'||unit==='grams'?1:unit==='kg'||unit==='kilogram'||unit==='kilograms'?1000:null;
  const reference=row.composition?.per100g;
  if(!(amount>0)||factor===null||!reference||![reference.protein,reference.carbs].every(value=>typeof value==='number'&&Number.isFinite(value)&&value>=0))continue;
  protein+=reference.protein*amount*factor/100/servings;
  carbs+=reference.carbs*amount*factor/100/servings;
  counted+=1;
 }
 return {protein,carbs,counted,total,servings};
}

// Protein that a recipe is certain to contain, from foods listed by weight (g, kg, oz or lb).
// Each food group uses the lowest typical protein per 100 g of the raw food (USDA FoodData Central SR Legacy ranges:
// raw poultry, meat and fish 17 to 25 g, dry lentils and beans 19 to 25 g, firm tofu 8 to 17 g). Bone-in cuts count less
// because the weight includes bone. No weight is guessed for "2 pieces" or "1 cup", so those add nothing.
// The result is a floor: the recipe holds at least this much, and usually more.
const MASS = { g: 1, gram: 1, grams: 1, kg: 1000, kilogram: 1000, kilograms: 1000, oz: 28.3495, ounce: 28.3495, ounces: 28.3495, lb: 453.592, lbs: 453.592, pound: 453.592, pounds: 453.592 };
const MEAT_FISH = /\b(chicken|turkey|duck|goose|beef|steaks?|veal|pork|lamb|mutton|goat|venison|rabbit|fish|salmon|tuna|cod|haddock|tilapia|catfish|trout|mackerel|sardines?|snapper|sea bass|halibut|shrimps?|prawns?|crabs?|lobsters?|crayfish|mussels?|clams?|oysters?|squid|octopus|scallops?|liver|brisket|sirloin|tenderloin|minced? (?:beef|pork|lamb|turkey|chicken)|ground (?:beef|turkey|pork|lamb|chicken))\b/i;
const NOT_THE_MEAT = /\b(bacon|stock|broth|bouillon|sauce|paste|cubes?|powder|oil|fat|skin|drippings?|gelatin|seasoning|spice|flavou?r|fried rice|noodles?|curry paste|crackers?|flakes)\b/i;
const BONE_IN = /\b(bone-in|on the bone|ribs?|wings?|drumsticks?|legs?|oxtails?|shanks?|necks?|feet|whole|heads?|carcass|backs?)\b/i;
const DRY_LEGUME = /\b(lentils?|chickpeas?|black-eyed peas?|cowpeas?|split peas?|beans?)\b/i;
const NOT_THE_LEGUME = /\b(green|string|runner|bean sprouts?|sprouts?|butter beans?|paste|sauce|cooked|canned|tinned|boiled)\b/i;
const COOKED_LEGUME = /\b(cooked|canned|tinned|boiled)\b/i;
export function proteinFloor(recipe){
 const servings=Number(recipe?.servings);
 if(!Number.isInteger(servings)||servings<1||servings>24)return null;
 let protein=0,counted=0;
 for(const row of (recipe?.ingredients||[]).filter(item=>!item.optional)){
  const amount=parseQuantity(row.amount),factor=MASS[String(row.unit||'').toLowerCase().trim()];
  if(!(amount>0)||!factor)continue;
  const name=String(row.name||''),words=`${name} ${row.note||''}`;
  let per100=0;
  if(MEAT_FISH.test(name)&&!NOT_THE_MEAT.test(name))per100=BONE_IN.test(words)?10:16;
  else if(DRY_LEGUME.test(name)&&!NOT_THE_LEGUME.test(name))per100=17;
  else if(DRY_LEGUME.test(name)&&COOKED_LEGUME.test(words)&&!/\b(green|string|runner|sprouts?|paste|sauce)\b/i.test(words))per100=6;
  else if(/\btempeh\b/i.test(name))per100=18;
  else if(/\btofu\b/i.test(name))per100=4.5;
  if(!per100)continue;
  protein+=per100*amount*factor/100/servings;
  counted+=1;
 }
 return {protein,counted,servings};
}
