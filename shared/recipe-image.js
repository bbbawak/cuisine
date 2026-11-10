import {recipeImages} from './recipe-image-records.js';
import {recipeImageKey} from './recipe-image-key.js';
export function withBackfilledImage(recipe,records=recipeImages) {
 if(recipe.source==='community'||recipe.ownerId||recipe.imageSource==='upload')return recipe;
 const row=records[recipe.id];
 if(!row||row.state!=='ready'||row.reviewStatus!=='approved'||row.key!==recipeImageKey(recipe)||!String(row.image||'').startsWith('/photos/'))return recipe;
 return {...recipe,image:row.image,imageSource:'generated',imageModel:row.model,imageLabel:'AI-generated image. Not a photograph of this preparation.',imageCredit:'',imageWidth:row.width,imageHeight:row.height,imageVariants:row.variants||[],imageStyleVersion:row.styleVersion};
}
