import {createHash} from 'node:crypto';
// Imported text remains in a review queue. A supplied license is an assertion, not verification.
export function stageCatalogImports(input,previous=[]){
 if(!Array.isArray(input)||input.length>1000)throw new Error('Import batches contain up to 1000 records.');
 const records=new Map(previous.map(item=>[item.id,item]));
 for(const row of input){const {recipe,provenance}=row||{};
  if(!row.dishKey||!row.variantKey||!recipe?.title||!Number.isInteger(recipe.servings)||recipe.servings<1||!recipe.ingredients?.length||recipe.ingredients.some(item=>!item.name||!String(item.amount||'').trim())||!recipe.steps?.length)throw new Error('Each import needs dish and variation keys, servings, measured ingredients and written steps.');
  if(!/^https:\/\/[^\s]+$/.test(provenance?.sourceUrl||'')||!['CC0-1.0','CC-BY-4.0','CC-BY-SA-4.0','permission'].includes(provenance?.license)||!provenance.attribution||!provenance.retrievedAt||!Number.isFinite(Date.parse(provenance.retrievedAt))||(provenance.license==='permission'&&!provenance.permissionReference))throw new Error('Document the source, permitted license, attribution, retrieval date and any permission reference.');
  const id='import-'+createHash('sha256').update(JSON.stringify([provenance.sourceUrl,row.dishKey,row.variantKey])).digest('hex').slice(0,24);
  records.set(id,{id,dishKey:row.dishKey,variantKey:row.variantKey,recipe:structuredClone(recipe),provenance:structuredClone(provenance),publicationStatus:'staged',validationStatus:'needs-rights-and-recipe-review',updatedAt:new Date().toISOString()});
 }
 return [...records.values()];
}
