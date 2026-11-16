// A verified creator is an account a person at Cuisine reviewed by hand.
// Do not add a name here without that check. The badge is not for sale.
export const VERIFIED_CHECK = 'A person at Cuisine reviewed this account by hand. The badge is not for sale, and it is not a culinary degree. It does not mean the recipes were kitchen-tested.';

export const verifiedCreators = [];

export function verifiedCreator(username) {
  const key = String(username || '').trim().toLowerCase();
  if (!key) return null;
  return verifiedCreators.find((creator) => String(creator.username || '').toLowerCase() === key) || null;
}
