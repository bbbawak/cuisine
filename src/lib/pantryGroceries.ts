import { kitchen } from '@/lib/kitchen';
import { foodKey, PantryReview } from '../../shared/pantry-match';
export async function addPantryGroceries(recipeId:string,review:PantryReview){
 const current=await kitchen.shop();const added:string[]=[],existing:string[]=[];
 for(const line of review.missing){if(line.amount===null||line.amount<=0)continue;const id=`pantry-gap:${recipeId}:${foodKey(line.name)}:${Date.now()}`;if(current.some(row=>!row.done&&foodKey(row.name)===foodKey(line.name))){existing.push(line.name);continue;}current.push({id,name:line.name,amount:`${Number(line.amount.toPrecision(8))} ${line.unit}`.trim(),done:false});added.push(line.name);}
 if(added.length)await kitchen.saveShop(current);
 return `${added.length?`Added ${added.join(', ')}.`:'No new items added.'}${existing.length?` Already listed: ${existing.join(', ')}. Review their quantities in your grocery list.`:''}${review.unknown.length?' Unverified quantities were not added automatically.':''}`;
}
