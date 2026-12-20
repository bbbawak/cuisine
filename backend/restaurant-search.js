// Google Places API (New) v1 Text Search. No stored review/photo data, no invented reservations.
const failure = (status, message) => Object.assign(new Error(message), { status });
export async function findRestaurants({ query, area, apiKey, fetcher = fetch } = {}) {
  const food = typeof query === 'string' ? query.trim() : '';
  const location = typeof area === 'string' ? area.trim() : '';
  if (!location || location.length > 80 || food.length > 120) throw failure(400, 'Enter a city or ZIP code and a restaurant or cuisine.');
  if (!apiKey?.trim()) throw failure(503, 'Live restaurant search is not connected. Open Google Maps to find restaurants.');
  let response;
  try {
    response = await fetcher('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': apiKey.trim(),
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress' },
      body: JSON.stringify({ textQuery: [food || 'Restaurants', location].join(' in '), includedType: 'restaurant', pageSize: 10 }),
      redirect: 'error', signal: AbortSignal.timeout(10000),
    });
  } catch { throw failure(502, 'Restaurant search is unavailable right now.'); }
  if (!response.ok) throw failure(response.status === 429 ? 429 : 502, 'Restaurant search could not be completed. Try Google Maps.');
  const data = await response.json().catch(() => null);
  // No results can be an empty object.
  if (!data || typeof data !== 'object' || (data.places !== undefined && !Array.isArray(data.places))) throw failure(502, 'Restaurant search returned an invalid response.');
  const seen = new Set();
  const restaurants = [];
  for (const place of data.places || []) {
    const id = typeof place?.id === 'string' ? place.id : '';
    const name = typeof place?.displayName?.text === 'string' ? place.displayName.text.trim() : '';
    const address = typeof place?.formattedAddress === 'string' ? place.formattedAddress.trim() : '';
    if (!/^[a-zA-Z0-9_-]{1,250}$/.test(id) || !name || !address || seen.has(id)) continue;
    seen.add(id);
    restaurants.push({ id, name: name.slice(0,160), address: address.slice(0,250) });
    if (restaurants.length >= 10) break;
  }
  return { restaurants, provider: 'Google Maps' };
}
