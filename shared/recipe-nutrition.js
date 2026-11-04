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
