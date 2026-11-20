type ShopLine = { id: string; name: string; amount: string; done: boolean; source?: string; ingredientUnit?: string; planned?: string };
type Change = { name: string; amount: string };
export function weekGroceryChanges(before: ShopLine[], after: ShopLine[]): { add: Change[]; remove: Change[]; adjust: (Change & { before: string })[] };
