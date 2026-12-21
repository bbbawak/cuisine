import {cardPhoto} from './card-photo.js';
import {classifications} from './catalog-model.js';
const clean = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const EQUIPMENT=[['blender','Blender'],['oven','Oven'],['baking tray','Baking tray'],['baking dish','Baking dish'],['skillet','Skillet'],['saucepan','Saucepan'],['steamer','Steamer'],['pot','Pot'],['pan','Pan'],['bowl','Mixing bowl'],['sieve','Sieve'],['grill','Grill'],['wok','Wok']];
const amountKnown=value=>/\d|[¼½¾⅓⅔⅛⅜⅝⅞]/.test(String(value??''))&&!/^(?:0|0\.0+)\s*$/.test(String(value).trim());
export function auditRecipe(recipe={}) {
 const missing=[]; const review=[];
 for(const field of ['id','title','description','cuisine'])if(!String(recipe[field]||'').trim())missing.push(field);
 if(!(Number(recipe.servings)>0))missing.push('servings');
 if(!(Number(recipe.minutes)>0))missing.push('total-time');
 if(!Array.isArray(recipe.ingredients)||!recipe.ingredients.length)missing.push('ingredients');
 if(!Array.isArray(recipe.steps)||!recipe.steps.length||recipe.steps.some(step=>typeof step!=='string'||step.trim().length<12))missing.push('instructions');
 const unknown=(recipe.ingredients||[]).filter(item=>!item.name||(!amountKnown(item.amount)&&!/^to taste$/i.test(String(item.amount||'').trim()))).map(item=>item.name||'Unnamed ingredient');
 if(unknown.length)missing.push('ingredient-quantities');
 if(!recipe.equipment?.length)missing.push('equipment');
 if(!recipe.slug)missing.push('slug');
 const labels=classifications(recipe);
 const misplaced=/^(seafood|vegetarian|vegan|breakfast|lunch|dinner|quick meals?)$/i.test(String(recipe.cuisine||''));
 if(misplaced)missing.push('cuisine-is-a-filter');
 const sources=(recipe.originSources||[]).filter(url=>typeof url==='string'&&/^https:\/\//.test(url));
 const culinary=sources.filter(url=>!/(?:fda\.gov|foodsafety\.gov|fsis\.usda\.gov|cdc\.gov)/.test(url));
 if(!culinary.length)review.push('culinary-reference');
 if(!recipe.substitutions?.length)review.push('substitutions');
 if(!recipe.storageGuidance?.length)review.push('recipe-specific-storage-review');
 const method=(recipe.steps||[]).join(' ');
 if(/\bblend\b[^.]*\bwater\b/i.test(method)&&!(recipe.ingredients||[]).some(row=>/\bwater\b/i.test(row.name)))review.push('unmeasured-blending-water');
 if(!recipe.kitchenTest?.documented)review.push('not-kitchen-tested');
 if(recipe.equipmentInferred)review.push('inferred-equipment');
 return {id:recipe.id||'',complete:missing.length===0,missing,review,unknownQuantities:unknown,classificationValid:!!recipe.cuisine&&!misplaced,classification:labels,culinarySources:culinary,sourceReview:recipe.sourceReview?.status||'pending',imagePresent:!!recipe.image,destination:recipe.id?`/home/recipe/${encodeURIComponent(recipe.id)}`:''};
}
// Deterministic additions only for bundled seed records. Never rewrites creator-owned content,
// quantities, methods, regional claims, or review/test status.
export function completeSeedMetadata(recipe) {
 if(recipe.source==='community'||recipe.ownerId)return recipe;
 const next={...recipe,slug:recipe.slug||String(recipe.id||''),aliases:recipe.aliases||[]};
 if(next.imageSource==='photograph'&&/^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(String(next.image||'')))next.image=cardPhoto(next.image,480);
 if(!next.description&&next.ingredients?.length)next.description=`${next.variant||next.title}. Prepared with ${next.ingredients.slice(0,5).map(item=>item.name).join(', ')}.`;
 if(!next.equipment?.length){const text=clean((next.steps||[]).join(' '));const found=EQUIPMENT.filter(([word])=>new RegExp(`\\b${word}\\b`).test(text)).map(([,name])=>name);if(/\bblend\b/.test(text))found.push('Blender');if(/\bsteam\b/.test(text))found.push('Steamer');if(found.length){next.equipment=[...new Set(found)];next.equipmentInferred=true;}}
 return next;
}
export function auditCatalog(recipes=[]) {
 const rows=recipes.map(auditRecipe);const ids=new Map();const identities=new Map();
 for(const r of recipes){ids.set(r.id,(ids.get(r.id)||0)+1);const key=JSON.stringify([clean(r.title),clean(r.cuisine),(r.ingredients||[]).map(i=>[clean(i.name),i.amount,i.unit]),r.steps]);if(!identities.has(key))identities.set(key,[]);identities.get(key).push(r.id);}
 return {totals:{published:rows.length,complete:rows.filter(r=>r.complete).length,incomplete:rows.filter(r=>!r.complete).length,validClassifications:rows.filter(r=>r.classificationValid).length,imageUrls:rows.filter(r=>r.imagePresent).length,duplicateIds:[...ids.values()].filter(n=>n>1).length,exactDuplicateRecords:[...identities.values()].filter(v=>v.length>1).length,awaitingEditorialReview:rows.filter(r=>r.sourceReview!=='reviewed').length},duplicateIds:[...ids].filter(([,n])=>n>1).map(([id])=>id),exactDuplicates:[...identities.values()].filter(v=>v.length>1),recipes:rows};
}
