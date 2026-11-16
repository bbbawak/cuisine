// Wikimedia Commons photographs for dishes that had no picture. Each file was opened and checked against the dish.
// A photograph here is of the dish, not of this exact preparation, and says so. Nothing is generated.
const FILES = {
  'pizza-margherita': ['Photo: Bex Walton, CC BY 2.0, via Wikimedia Commons', 'Pizza Margherita'],
  lasagna: ['Photo: jules / stonesoup, CC BY 2.0, via Wikimedia Commons', 'Lasagna alla Bolognese'],
  carbonara: ['Photo: Javier Somoza, CC BY-SA 4.0, via Wikimedia Commons', 'Spaghetti Carbonara'],
  'eggplant-parm': ['Photo: Schellenberg, CC BY-SA 4.0, via Wikimedia Commons', 'Eggplant Parmigiana'],
  'kung-pao': ['Photo: Steven G. Johnson, CC BY-SA 3.0, via Wikimedia Commons', 'Kung Pao Chicken'],
  'mapo-tofu': ['Photo: ZhengZhou, CC BY-SA 4.0, via Wikimedia Commons', 'Mapo Tofu'],
  bourguignon: ['Photo: Slayschips, CC BY-SA 4.0, via Wikimedia Commons', 'Beef Bourguignon'],
  'onion-soup': ['Photo: Ludovic Péron, CC BY-SA 3.0, via Wikimedia Commons', 'French Onion Soup'],
  quiche: ['Photo: Donna Alvita, CC BY-SA 4.0, via Wikimedia Commons', 'Quiche Lorraine'],
  'hol-maamoul': ['Photo: fugzu, CC BY 2.0, via Wikimedia Commons', 'Date Maamoul'],
};

export function withCommonsPhoto(recipe) {
  const found = FILES[recipe.id];
  if (!found || recipe.image) return recipe;
  const [credit] = found;
  return {
    ...recipe,
    image: `/photos/commons-${recipe.id}.jpg`,
    imageSource: 'photograph',
    imageCredit: credit,
    imageLabel: `Photograph from Wikimedia Commons (${credit}). Not a photograph of this exact preparation.`,
  };
}
