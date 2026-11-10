export const IMAGE_STYLE_VERSION = 'cuisine-ceramic-v2';
export function recipeImageKey(recipe,style=IMAGE_STYLE_VERSION) {
 const text=JSON.stringify([style,recipe.id,recipe.title,recipe.cuisine,recipe.variant||'',recipe.servings,(recipe.ingredients||[]).map(i=>[i.name,i.amount,i.unit,i.note||'']),recipe.steps||[],recipe.accompaniments||[]]);
 let a=2166136261,b=2246822519;for(const ch of text){a=Math.imul(a^ch.charCodeAt(0),16777619);b=Math.imul(b^ch.charCodeAt(0),3266489917);}return `${(a>>>0).toString(16).padStart(8,'0')}${(b>>>0).toString(16).padStart(8,'0')}`;
}
