// A plain browse lists the stored recipes. On Vercel the stored set is not re-synced with the recipes shipped in the app, so a shipped
// recipe the database lacks (Pizza Margherita, Lasagna) would never appear in Explore. Text searches already add such recipes; a browse
// adds them too, after the stored ones and under the same filters, and never replaces or duplicates a stored recipe.
import { searchCatalog } from '../shared/catalog-search.js';

export function bundledBrowseExtras(bundled, query, seen) {
  const found = searchCatalog(bundled, { ...query, q: '', offset: 0, limit: '1000', cursor: '' });
  return (found.recipes || []).filter((recipe) => !seen.has(recipe.id));
}
