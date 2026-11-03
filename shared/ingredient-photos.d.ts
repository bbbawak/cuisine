export type IngredientPhoto = { match: string; name: string; image: string; credit: string };
export const INGREDIENT_PHOTOS: IngredientPhoto[];
export function ingredientPhoto(name: string): IngredientPhoto | null;
