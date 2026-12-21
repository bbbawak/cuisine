// A failed region must not erase successfully loaded destinations.
export async function loadDiscoverPlaces(places, loadRegion, loadWrittenRegion = () => []) {
  const featured = (records) => records.filter((recipe) => recipe.image && recipe.ingredients?.length).slice(0, 6);
  return Promise.all(places.map(async ({ cuisine }) => {
    try {
      const records = await loadRegion(cuisine);
      return { cuisine, recipes: featured(records), unavailable: false };
    } catch {
      try {
        return { cuisine, recipes: featured(loadWrittenRegion(cuisine)), unavailable: true };
      } catch {
        return { cuisine, recipes: [], unavailable: true };
      }
    }
  }));
}

// Direct clips links and existing clips-specific parameters keep their original behavior.
export function shouldShowDiscoverPlaces({ places, clips, preferences, start } = {}) {
  return places === '1' && clips !== '1' && !preferences && !start;
}
