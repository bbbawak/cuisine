import { generatedUnpictured } from './generated-unpictured.js';
// These saved files depict a different dish from the recipe. They stay off every card.
export const unpicturedRecipes = new Set([
  ...generatedUnpictured,
  'curry',
  'waakye',
  'masalaomelette',
  'congee',
  'beansplantain',
  'nasigoreng',
  'maccheese',
  // The render for Cameroon Egusi Soup shows raw ingredients, not a soup. Nothing shows until an accurate picture exists.
  'egusi-cm',
  // Reviewed 2026-11-15: raw eggs, an onion and a bowl of grain beside a green crumbly mix. An ingredient arrangement, not a finished soup.
  'egusi',
  // Credited only as "Wikimedia Commons, CC BY-SA": no photographer, no file, no page. Withheld until the source is found or the picture is replaced.
  'cornchaff',
  'eru',
  'katikati',
]);

// These recipe cards had imagery that did not substantiate the exact preparation.
// Dish overviews may still use a properly credited photograph of a named variant.
export const needsPreparationPhoto = new Set(['ndole', 'ndole-shrimp', 'egusi', 'egusi-2', 'jollof', 'jollof-cm']);

const rejectedAsset = /(?:^|\/)(?:editorial-ndole|ndole-coco-lago|ref-ndole-shrimp|editorial-egusi|egusi-soup-onyenachi64|editorial-jollof)\.(?:jpe?g|png|webp)(?:[-?#]|$)/i;

export function recipePhotoWithheld(id, url = '') {
  return needsPreparationPhoto.has(id) || unpicturedRecipes.has(id) || rejectedAsset.test(String(url));
}

export function suppressUnmatchedRecipePhoto(recipe, image) {
  if (!recipePhotoWithheld(recipe.id, image.image)) return image;
  return {
    ...image, image: '', imageId: '', imageSource: '', imageStatus: '', imageLevel: 0,
    imageLabel: '', imageCredit: '',
  };
}

// Shared by the renderer and home curation: never promote imagery the renderer will withhold.
export function canDisplayRecipePhoto(recipe) {
  const image = String(recipe?.image || '').trim();
  if (!image || recipePhotoWithheld(recipe.id, image)) return false;
  return recipe.imageSource === 'generated' || /^\/photos\//i.test(image)
    || !recipe.imageLevel || recipe.imageLevel <= 2;
}
