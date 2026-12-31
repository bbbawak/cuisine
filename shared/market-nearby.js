// The nearby-store endpoint and price endpoint can list the very same branches.
// Merge identical displayed branch labels, not chains: addresses remain distinct.
export function mergeNearbyRetailers(retailers = [], places = []) {
  const result = [], seen = new Set();
  for (const item of [...retailers.map(row=>({label:row?.name})), ...places.map(row=>({label:row?.label || row?.name}))]) {
    const label = typeof item.label==='string' ? item.label.trim().replace(/\s+/g,' ') : '';
    const key = label.normalize('NFKC').toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push({key,label});
  }
  return result;
}
