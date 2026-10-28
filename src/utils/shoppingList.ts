import { Recipe, Ingredient, PantryItem } from '../types';

/**
 * Unit conversion map for normalizing ingredient units
 */
const UNIT_CONVERSIONS = {
  g: 'g',
  gram: 'g',
  grams: 'g',
  kilogram: 'kg',
  kilograms: 'kg',
  kg: 'kg',
  ml: 'ml',
  milliliter: 'ml',
  milliliters: 'ml',
  l: 'l',
  liter: 'l',
  liters: 'l',
  cup: 'cup',
  cups: 'cup',
  tsp: 'tsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  tbsp: 'tbsp',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  oz: 'oz',
  ounce: 'oz',
  ounces: 'oz',
  pound: 'lb',
  pounds: 'lb',
  lb: 'lb',
};

/**
 * Grocery categories for organizing shopping list items
 */
const GROCERY_CATEGORIES = {
  'Produce': ['apple', 'banana', 'orange', 'strawberry', 'berry', 'fruit', 'vegetable', 
              'lettuce', 'spinach', 'kale', 'onion', 'garlic', 'tomato', 'potato', 'carrot', 
              'celery', 'cucumber', 'pepper', 'zucchini', 'squash', 'avocado', 'lemon', 'lime'],
  'Meat & Seafood': ['chicken', 'beef', 'pork', 'lamb', 'turkey', 'fish', 'salmon', 'tuna', 
                     'shrimp', 'crab', 'lobster', 'meat', 'steak', 'ground', 'bacon', 'sausage'],
  'Dairy & Eggs': ['milk', 'cheese', 'yogurt', 'cream', 'butter', 'egg', 'dairy'],
  'Bakery': ['bread', 'roll', 'bagel', 'muffin', 'cake', 'cookie', 'pastry', 'dough', 'flour', 'baking'],
  'Pantry': ['rice', 'pasta', 'noodle', 'cereal', 'grain', 'bean', 'lentil', 'canned', 'sauce', 
             'oil', 'vinegar', 'condiment', 'spice', 'herb', 'salt', 'pepper', 'sugar', 'syrup', 'honey'],
  'Frozen': ['frozen', 'ice cream', 'freezer'],
  'Beverages': ['water', 'juice', 'soda', 'tea', 'coffee', 'drink', 'wine', 'beer', 'alcohol'],
  'Snacks': ['chip', 'cracker', 'nut', 'snack', 'chocolate', 'candy', 'popcorn'],
  'Other': []
};

/**
 * Group an ingredient into its appropriate grocery category
 */
const categorizeIngredient = (ingredient: Ingredient): string => {
  const name = ingredient.name.toLowerCase();
  
  for (const [category, terms] of Object.entries(GROCERY_CATEGORIES)) {
    if (terms.some(term => name.includes(term))) {
      return category;
    }
  }
  
  return 'Other';
};

/**
 * Normalize the unit of an ingredient
 */
const normalizeUnit = (unit: string): string => {
  const lowercaseUnit = unit.toLowerCase().trim();
  return UNIT_CONVERSIONS[lowercaseUnit] || lowercaseUnit;
};

/**
 * Check if an ingredient is already in the pantry
 */
const isInPantry = (ingredient: Ingredient, pantryItems: PantryItem[]): boolean => {
  return pantryItems.some(item => 
    item.name.toLowerCase().includes(ingredient.name.toLowerCase()) || 
    ingredient.name.toLowerCase().includes(item.name.toLowerCase())
  );
};

/**
 * Combine similar ingredients in a shopping list
 */
const combineIngredients = (ingredients: Ingredient[]): Ingredient[] => {
  const combinedMap = new Map<string, Ingredient>();
  
  ingredients.forEach(ingredient => {
    const key = ingredient.name.toLowerCase();
    const normalizedUnit = normalizeUnit(ingredient.unit);
    
    if (combinedMap.has(key)) {
      const existing = combinedMap.get(key)!;
      
      // Only combine if units match
      if (normalizeUnit(existing.unit) === normalizedUnit) {
        existing.quantity += ingredient.quantity;
      } else {
        // If units don't match, keep both (add counter to make unique)
        combinedMap.set(`${key}_${normalizedUnit}`, {
          ...ingredient,
          unit: normalizedUnit
        });
      }
    } else {
      combinedMap.set(key, {
        ...ingredient,
        unit: normalizedUnit
      });
    }
  });
  
  return Array.from(combinedMap.values());
};

export interface ShoppingListItem {
  name: string;
  quantity: number;
  unit: string;
  category: string;
  recipe: string;
  checked: boolean;
}

/**
 * Generate a shopping list from a list of recipes, excluding items in pantry
 */
export const generateShoppingList = (
  recipes: Recipe[], 
  pantryItems: PantryItem[] = []
): ShoppingListItem[] => {
  // Extract all ingredients from recipes
  const allIngredients = recipes.flatMap(recipe => 
    recipe.ingredients.map(ingredient => ({
      ...ingredient,
      recipe: recipe.title
    }))
  );
  
  // Filter out ingredients already in pantry
  const neededIngredients = allIngredients.filter(ingredient => 
    !isInPantry(ingredient, pantryItems)
  );
  
  // Combine similar ingredients
  const combinedIngredients = combineIngredients(neededIngredients);
  
  // Transform to shopping list format with categories
  return combinedIngredients.map(ingredient => ({
    name: ingredient.name,
    quantity: ingredient.quantity,
    unit: ingredient.unit,
    category: categorizeIngredient(ingredient),
    recipe: (ingredient as any).recipe || 'Unknown',  // Extra property added earlier
    checked: false
  }));
};

/**
 * Group shopping list items by category
 */
export const groupShoppingListByCategory = (
  items: ShoppingListItem[]
): Record<string, ShoppingListItem[]> => {
  return items.reduce((grouped, item) => {
    if (!grouped[item.category]) {
      grouped[item.category] = [];
    }
    grouped[item.category].push(item);
    return grouped;
  }, {} as Record<string, ShoppingListItem[]>);
};

/**
 * Save a shopping list to local storage
 */
export const saveShoppingList = async (
  items: ShoppingListItem[],
  listName: string = 'default'
): Promise<void> => {
  try {
    const key = `shopping_list_${listName}`;
    const value = JSON.stringify({
      items,
      createdAt: new Date().toISOString(),
      lastUpdated: new Date().toISOString(),
    });
    
    await localStorage.setItem(key, value);
  } catch (err) {
    console.error('Failed to save shopping list:', err);
    throw new Error('Failed to save shopping list');
  }
};

/**
 * Load a shopping list from local storage
 */
export const loadShoppingList = async (
  listName: string = 'default'
): Promise<ShoppingListItem[]> => {
  try {
    const key = `shopping_list_${listName}`;
    const value = await localStorage.getItem(key);
    
    if (!value) {
      return [];
    }
    
    const parsed = JSON.parse(value);
    return parsed.items || [];
  } catch (err) {
    console.error('Failed to load shopping list:', err);
    return [];
  }
};

/**
 * Update the checked status of a shopping list item
 */
export const updateShoppingListItem = async (
  itemIndex: number,
  checked: boolean,
  listName: string = 'default'
): Promise<ShoppingListItem[]> => {
  try {
    const items = await loadShoppingList(listName);
    
    if (itemIndex >= 0 && itemIndex < items.length) {
      items[itemIndex].checked = checked;
      await saveShoppingList(items, listName);
    }
    
    return items;
  } catch (err) {
    console.error('Failed to update shopping list item:', err);
    throw new Error('Failed to update shopping list item');
  }
};

/**
 * Clear all checked items from a shopping list
 */
export const clearCheckedItems = async (
  listName: string = 'default'
): Promise<ShoppingListItem[]> => {
  try {
    const items = await loadShoppingList(listName);
    const filteredItems = items.filter(item => !item.checked);
    await saveShoppingList(filteredItems, listName);
    return filteredItems;
  } catch (err) {
    console.error('Failed to clear checked items:', err);
    throw new Error('Failed to clear checked items');
  }
}; 