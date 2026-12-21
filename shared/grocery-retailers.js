// Shopper-facing chains. A link is an ad the cook can open. It is not a verified price.

export const GROCERY_RETAILERS = [
  { id: 'kroger', name: 'Kroger', ads: ['https://www.kroger.com/i/weekly-ad-digital'], finder: 'https://www.kroger.com/stores/search' },
  { id: 'publix', name: 'Publix', ads: ['https://www.publix.com/savings'], finder: 'https://www.publix.com/locations' },
  { id: 'walmart', name: 'Walmart', ads: ['https://www.walmart.com/c/kp/weekly-ads-grocery'], finder: 'https://www.walmart.com/store/finder' },
  { id: 'aldi', name: 'ALDI', ads: ['https://www.aldi.us/store/aldi/pages/weekly-specials'], finder: 'https://www.aldi.us/store/aldi/pages/store-finder' },
  { id: 'target', name: 'Target', ads: ['https://www.target.com/weeklyad'], finder: 'https://www.target.com/store-locator/find-stores' },
  { id: 'lidl', name: 'Lidl', ads: ['https://www.lidl.com/c/explore-page/'] },
  { id: 'ingles', name: 'Ingles', ads: ['https://www.ingles-markets.com/weekly-ads'], georgia: true },
  { id: 'food-lion', name: 'Food Lion', ads: ['https://foodlion.com/weekly-specials/mvp-program/'], georgia: true },
  { id: 'sprouts', name: 'Sprouts', ads: ['https://www.sprouts.com/faq/'], georgia: true },
  { id: 'whole-foods', name: 'Whole Foods', ads: ['https://www.wholefoodsmarket.com/sales-flyer'] },
  { id: 'heb', name: 'H-E-B', ads: ['https://www.heb.com/collections/weekly-ad'] },
  { id: 'safeway', name: 'Safeway', ads: ['https://local.safeway.com/'] },
  { id: 'albertsons', name: 'Albertsons', ads: ['https://local.albertsons.com/'] },
  { id: 'meijer', name: 'Meijer', ads: ['https://www.meijer.com/shopping/weekly-ad'] },
  { id: 'hy-vee', name: 'Hy-Vee', ads: ['https://www.hy-vee.com/deals/weekly-ads'] },
  { id: 'shoprite', name: 'ShopRite', ads: ['https://www.shoprite.com/digital-coupon'] },
  { id: 'giant-food', name: 'Giant Food', ads: ['https://giantfood.com/savings/coupons/browse'] },
  { id: 'giant-company', name: 'The GIANT Company', ads: ['https://giantfoodstores.com/circulars'] },
  { id: 'grocery-outlet', name: 'Grocery Outlet', ads: ['https://www.groceryoutlet.com/'] },
  { id: 'hmart', name: 'H Mart', ads: ['https://support.hmart.com/hc/en-us/articles/4408927748627-Where-can-I-check-for-H-Mart-s-weekly-sales-and-events'], georgia: true },
  { id: 'ranch-99', name: '99 Ranch', ads: ['https://www.99ranch.com/stores/promotions/1102'] },
  { id: 'costco', name: 'Costco', ads: ['https://www.costco.com/o/-/warehouse-savings'], membership: true },
  { id: 'sams', name: "Sam's Club", ads: ['https://www.samsclub.com/'], finder: 'https://www.samsclub.com/club-finder', membership: true },
  { id: 'bjs', name: "BJ's", ads: ['https://www.bjs.com/deals/smart-saver/'], membership: true },
];

const ALIASES = [
  ['giant food stores', 'giant-company'],
  ['the giant company', 'giant-company'],
  ['giant food', 'giant-food'],
  ['sprouts farmers market', 'sprouts'],
  ['h mart', 'hmart'],
  ['h-mart', 'hmart'],
  ['99 ranch', 'ranch-99'],
  ['sam\'s club', 'sams'],
  ['sams club', 'sams'],
  ['bj\'s', 'bjs'],
  ['bjs wholesale', 'bjs'],
  ['food lion', 'food-lion'],
  ['whole foods', 'whole-foods'],
  ['h-e-b', 'heb'],
  ['heb', 'heb'],
  ['grocery outlet', 'grocery-outlet'],
  ['hy-vee', 'hy-vee'],
  ['shoprite', 'shoprite'],
  ['ingles', 'ingles'],
  ['publix', 'publix'],
  ['kroger', 'kroger'],
  ['walmart', 'walmart'],
  ['aldi', 'aldi'],
  ['target', 'target'],
  ['lidl', 'lidl'],
  ['safeway', 'safeway'],
  ['albertsons', 'albertsons'],
  ['meijer', 'meijer'],
  ['costco', 'costco'],
];

export function retailerById(id) {
  return GROCERY_RETAILERS.find((store) => store.id === id) || null;
}

export function matchRetailerName(value) {
  const text = String(value || '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();
  if (!text || text === 'little giant') return null;
  const alias = ALIASES.find(([name]) => text === name || text.startsWith(`${name} `));
  return alias ? retailerById(alias[1]) : null;
}

export function isGeorgiaZip(zip) {
  const n = Number(zip);
  return (n >= 30000 && n <= 31999) || (n >= 39800 && n <= 39999);
}

export function georgiaAdRetailers() {
  return GROCERY_RETAILERS.filter((store) => store.georgia);
}
