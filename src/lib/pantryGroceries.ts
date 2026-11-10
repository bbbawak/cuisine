import { kitchen } from '@/lib/kitchen';
import { mergeGroceries } from '../../shared/grocery-merge';
import { PantryReview } from '../../shared/pantry-match';
// Missing amounts from a pantry check go through the same merge as every other grocery addition.
export async function addPantryGroceries(recipeId:string,review:PantryReview,recipeTitle=''){
 const additions=review.missing.filter(line=>line.amount!==null&&line.amount>0).map(line=>({id:`pantry-gap:${recipeId}:${line.name}`,name:line.name,amount:line.amount,unit:line.unit||'',recipeRefs:[{id:recipeId,title:recipeTitle}]}));
 const result=mergeGroceries(await kitchen.shop(),additions,{ensure:true});
 if(result.added.length||result.increased.length||result.referencesChanged)await kitchen.saveShop(result.items);
 return `${result.added.length?`Added ${result.added.join(', ')}.`:''}${result.increased.length?` Increased ${result.increased.join(', ')}.`:''}${!result.added.length&&!result.increased.length?'No new items added.':''}${result.unchanged.length?` Already listed: ${result.unchanged.join(', ')}.`:''}${review.unknown.length?' Unverified quantities were not added automatically.':''}`.trim();
}
