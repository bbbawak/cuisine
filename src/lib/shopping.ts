import type { ShopItem } from '@/lib/kitchen';
import { groceryQuantityError } from '../../shared/grocery-merge';
export const shoppingQuantityError = groceryQuantityError;
export function editShoppingQuantity(items:ShopItem[],id:string,amount:string){const problem=shoppingQuantityError(amount);if(problem)throw new Error(problem);return items.map(item=>item.id===id?{...item,amount:amount.trim().slice(0,80)}:item);}
export function activeShoppingItem(items:ShopItem[],name:string){const key=(value:string)=>value.trim().replace(/\s+/g,' ').toLowerCase();return items.find(item=>!item.done&&key(item.name)===key(name));}
