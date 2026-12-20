// These saved files depict a different dish from the recipe. They stay off every card.
export const unpicturedRecipes = new Set([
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

// Keep known rejected recipe photography out of the public response.
export function recipePhotoWithheld(id, image) {
  return unpicturedRecipes.has(String(id || '')) && Boolean(image);
}
export function suppressUnmatchedRecipePhoto(recipe, presented) {
  if (!recipePhotoWithheld(recipe?.id, presented?.image)) return presented;
  return { ...presented, image: '', imageId: '', imageSource: '', imageStatus: '', imageLevel: 0, imageLabel: '', imageCredit: '' };
}
