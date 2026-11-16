import { moreHolidayRecipes } from '../backend/holiday-more.js';
import { restHolidayRecipes } from '../backend/holiday-rest.js';
import { classicHolidayRecipes } from '../backend/holiday-classics.js';

// Suggested dishes for a named occasion. Not a complete traditional menu.
const baseMenus = {
  'Brunch': [['Mains', ['quiche', 'shakshuka', 'pancakes']], ['Something sweet', ['crepes', 'yogurtbowl']]],
  'Thanksgiving': [
    ['The bird', ['hol-roast-turkey', 'hol-dry-brined-turkey', 'hol-wet-brined-turkey', 'hol-spatchcock-turkey', 'hol-smoked-turkey', 'hol-cajun-turkey', 'hol-creole-turkey', 'hol-maple-glazed-turkey', 'hol-honey-glazed-turkey', 'hol-citrus-herb-turkey', 'hol-bacon-wrapped-turkey-breast', 'hol-turkey-roulade', 'hol-roasted-turkey-breast', 'hol-turkey-legs', 'hol-glazed-ham', 'hol-prime-rib', 'hol-pot-roast', 'hol-roast-duck', 'hol-baked-salmon', 'hol-stuffed-acorn-squash', 'hol-mushroom-wellington', 'hol-lentil-loaf']],
    ['Stuffing and dressing', ['hol-bread-stuffing', 'hol-cornbread-dressing', 'hol-sausage-stuffing', 'hol-oyster-stuffing', 'hol-wild-rice-stuffing', 'hol-mushroom-stuffing', 'hol-cranberry-walnut-stuffing']],
    ['Potatoes and sweet potatoes', ['hol-mashed-potatoes', 'hol-garlic-mashed-potatoes', 'hol-scalloped-potatoes', 'hol-potatoes-au-gratin', 'hol-sweet-potato-casserole', 'hol-candied-yams', 'hol-maple-sweet-potatoes']],
    ['Vegetables', ['hol-green-bean-casserole', 'hol-garlic-green-beans', 'hol-brussels-sprouts', 'hol-glazed-carrots', 'hol-roasted-butternut', 'hol-creamed-spinach', 'hol-corn-pudding', 'hol-roasted-root-vegetables']],
    ['Southern table', ['hol-baked-macaroni', 'hol-smothered-turkey-wings', 'hol-collard-greens', 'hol-hoppin-john', 'hol-buttermilk-biscuits', 'hol-cornbread']],
    ['Bread, sauce, and salad', ['hol-dinner-rolls', 'hol-turkey-gravy', 'hol-mushroom-gravy', 'hol-cranberry-sauce', 'hol-cranberry-orange-relish', 'hol-deviled-eggs', 'hol-cranberry-spinach-salad', 'hol-waldorf-salad', 'hol-broccoli-salad']],
    ['Pies and sweets', ['hol-pumpkin-pie', 'hol-pecan-pie', 'hol-apple-pie', 'hol-sweet-potato-pie', 'hol-pumpkin-bread']],
    ['Drinks', ['hol-hot-apple-cider', 'hol-cranberry-punch']],
    ['Family tables', ['jollof', 'egusi', 'lasagna', 'hol-pernil', 'hol-arroz-con-gandules', 'hol-pancit', 'hol-gumbo']],
  ],
  'Christmas': [
    ['Centerpiece', ['hol-glazed-ham', 'hol-prime-rib', 'hol-beef-tenderloin', 'hol-beef-wellington', 'hol-roast-turkey', 'hol-roast-duck', 'hol-roast-lamb', 'hol-pernil']],
    ['Sides', ['hol-garlic-mashed-potatoes', 'hol-scalloped-potatoes', 'hol-potatoes-au-gratin', 'hol-roast-potatoes', 'hol-brussels-sprouts', 'hol-glazed-carrots', 'hol-baked-macaroni', 'hol-collard-greens', 'hol-dinner-rolls', 'hol-yorkshire-pudding', 'hol-pigs-in-blankets']],
    ['Morning and sweets', ['hol-cinnamon-rolls', 'hol-gingerbread-cookies', 'hol-sugar-cookies', 'hol-eggnog', 'hol-christmas-pudding', 'hol-mince-pies', 'hol-apple-pie', 'hol-sweet-potato-pie']],
    ['Family tables', ['hol-arroz-con-gandules', 'hol-pancit', 'hol-pernil']],
  ],
  'New Year\'s': [
    ['The pot', ['hol-hoppin-john', 'hol-collard-greens', 'hol-cornbread']],
  ],
  'Easter': [
    ['Centerpiece', ['hol-roast-lamb', 'hol-glazed-ham']],
    ['Sides', ['hol-roast-potatoes', 'hol-mashed-potatoes', 'hol-roasted-asparagus', 'hol-brussels-sprouts', 'hol-dinner-rolls']],
    ['To share', ['hol-hot-cross-buns', 'hol-deviled-eggs']],
  ],
  'Ramadan': [
    ['To open the meal', ['hol-stuffed-dates', 'hol-harira', 'hol-fattoush']],
    ['Mains and snacks', ['hol-samosas', 'hol-ful-medames']],
    ['Before dawn', ['hol-oat-bowl']],
  ],
  'Iftar': [
    ['To open the meal', ['hol-stuffed-dates', 'hol-harira']],
    ['The table', ['hol-fattoush', 'hol-samosas', 'hol-sheer-khurma']],
  ],
  'Suhoor': [['Before dawn', ['hol-ful-medames', 'hol-oat-bowl', 'yogurtbowl', 'shakshuka']]],
  'Eid': [
    ['Centerpiece', ['hol-roast-lamb', 'hol-lamb-biryani']],
    ['With the meal', ['hol-samosas', 'hol-fattoush', 'hol-stuffed-dates']],
    ['Sweets', ['hol-sheer-khurma', 'hol-baklava']],
  ],
  'Lunar New Year': [
    ['The table', ['hol-dumplings', 'hol-steamed-fish', 'hol-longevity-noodles']],
    ['More of the meal', ['hol-spring-rolls', 'hol-nian-gao']],
  ],
  'Diwali': [
    ['Sweets', ['hol-gulab-jamun', 'hol-kheer']],
    ['Savory', ['hol-samosas', 'hol-chana-masala']],
  ],
  'Hanukkah': [['Fried in oil', ['hol-latkes', 'hol-applesauce', 'hol-sufganiyot']], ['A long braise', ['hol-brisket']]],
  'Passover': [['The seder table', ['hol-matzo-ball-soup', 'hol-charoset', 'hol-brisket']]],
  'Nowruz': [['The new year table', ['hol-kuku-sabzi', 'hol-sabzi-polo', 'hol-steamed-fish']]],
  'Warming meals': [['Mains', ['tagine', 'bourguignon', 'hol-brisket']], ['Soups', ['lentilsoup', 'onion-soup', 'hol-harira']]],
  'Fourth of July': [
    ['From the grill', ['hol-grilled-bbq-chicken']],
    ['With the meal', ['hol-potato-salad', 'hol-coleslaw', 'hol-corn-on-the-cob', 'hol-deviled-eggs', 'hol-cornbread', 'hol-lemonade']],
  ],
  'Halloween': [
    ['To cook', ['hol-pumpkin-soup', 'hol-pumpkin-bread', 'hol-roasted-pumpkin-seeds', 'hol-hot-apple-cider']],
    ['Sweets', ['hol-caramel-apples', 'hol-pumpkin-pie']],
  ],
  "Valentine's Day": [
    ['The plate', ['hol-beef-tenderloin', 'hol-baked-salmon', 'hol-chocolate-strawberries']],
  ],
  "St. Patrick's Day": [
    ['The plate', ['hol-corned-beef', 'hol-irish-soda-bread']],
  ],
  'Mardi Gras': [
    ['The table', ['hol-gumbo', 'hol-king-cake']],
  ],
  'Juneteenth': [
    ['The table', ['hol-grilled-bbq-chicken', 'hol-baked-macaroni', 'hol-collard-greens', 'hol-cornbread', 'hol-coleslaw', 'hol-hibiscus-tea']],
  ],
  'Kwanzaa': [
    ['Dishes families choose', ['jollof', 'egusi', 'hol-collard-greens', 'hol-hoppin-john', 'hol-cornbread']],
  ],
  'Super Bowl': [
    ['The spread', ['hol-buffalo-wings', 'hol-deviled-eggs']],
  ],
  'Barbecues': [['Mains', ['hol-grilled-bbq-chicken', 'barbecue-chicken', 'cheeseburger']], ['Sides', ['greek', 'chickpeasalad']]],
  'Picnics': [['To pack', ['hol-deviled-eggs', 'chickpeasalad', 'greek', 'hol-fattoush']], ['Something sweet', ['crepes']]],
  'Family meals': [['Mains', ['lasagna', 'jollof', 'teriyaki', 'hol-baked-macaroni']], ['Sides', ['ratatouille', 'greek', 'hol-mashed-potatoes']]],
  'Summer meals': [['Mains', ['hol-grilled-bbq-chicken', 'lemonsalmon', 'fish-tacos']], ['Sides', ['hol-potato-salad', 'hol-coleslaw', 'hol-corn-on-the-cob', 'hol-lemonade', 'caprese', 'greek', 'hol-fattoush']]],
  'Harvest cooking': [['From the oven', ['risotto', 'ratatouille', 'hol-sweet-potato-casserole', 'hol-roasted-butternut', 'hol-brussels-sprouts']], ['Fruit and soup', ['hol-pumpkin-soup', 'hol-pumpkin-pie', 'hol-apple-pie', 'hol-pumpkin-bread', 'hol-applesauce', 'lentilsoup']]],
  'Winter meals': [['The pot', ['hol-pot-roast', 'hol-roasted-root-vegetables', 'hol-hot-apple-cider']]],
  'Date night': [['Mains', ['seafood-linguine', 'risotto']], ['Something sweet', ['crepes']]],
  'Birthdays': [['The cake', ['hol-birthday-cake']], ['To share', ['hol-baked-macaroni', 'hol-dinner-rolls', 'hol-deviled-eggs', 'crepes']]],
  'Weddings': [['Feast dishes', ['hol-roast-lamb', 'hol-lamb-biryani', 'hol-baklava', 'hol-sheer-khurma']], ['With the meal', ['hol-fattoush', 'hol-dinner-rolls', 'hol-roast-potatoes']]],
  'Anniversaries': [['The meal', ['seafood-linguine', 'risotto', 'crepes']], ['The cake', ['hol-birthday-cake']]],
  'Potlucks': [['To carry', ['hol-baked-macaroni', 'hol-green-bean-casserole', 'hol-cornbread', 'hol-chana-masala', 'hol-deviled-eggs', 'hol-samosas', 'hol-dinner-rolls', 'chickpeasalad']]],
};

function attachSections(menus, recipes) {
  const out = {};
  for (const [name, groups] of Object.entries(menus)) out[name] = groups.map(([title, ids]) => [title, [...ids]]);
  for (const recipe of recipes) {
    for (const [occasion, section] of Object.entries(recipe.sections || {})) {
      if (!out[occasion]) out[occasion] = [];
      let group = out[occasion].find(([title]) => title === section);
      if (!group) { group = [section, []]; out[occasion].push(group); }
      if (!group[1].includes(recipe.id)) group[1].push(recipe.id);
    }
  }
  return out;
}

// Curation applied after every source is merged, so a recipe tagged in one file cannot slip a dish
// into a holiday it does not belong to. `remove` drops a dish from that occasion; `move` puts it in
// the named section; `add` lists dishes already in Cuisine that the occasion was missing; `order`
// fixes the section order. A dish appears at most once per occasion.
const CURATION = {
  Thanksgiving: {
    // Not Thanksgiving food: these were a "global table" row, not dishes cooked for the holiday.
    remove: ['jollof', 'egusi', 'lasagna', 'hol-bulgogi', 'hol-japchae', 'hol-adobo', 'hol-pepper-soup', 'hol-fried-plantains', 'hol-rice-and-peas', 'hol-pumpkin-spice-latte'],
    move: {
      'hol-glazed-ham': 'Other centerpieces', 'hol-prime-rib': 'Other centerpieces', 'hol-pot-roast': 'Other centerpieces',
      'hol-roast-duck': 'Other centerpieces', 'hol-roast-goose': 'Other centerpieces', 'hol-roast-chicken': 'Other centerpieces',
      'hol-baked-salmon': 'Other centerpieces',
      'hol-stuffed-acorn-squash': 'Vegetarian centerpieces', 'hol-mushroom-wellington': 'Vegetarian centerpieces', 'hol-lentil-loaf': 'Vegetarian centerpieces',
      'hol-deviled-eggs': 'Appetizers', 'hol-spinach-artichoke-dip': 'Appetizers',
      'hol-pernil': 'Also on many American tables', 'hol-arroz-con-gandules': 'Also on many American tables', 'hol-tamales': 'Also on many American tables',
      'hol-pancit': 'Also on many American tables', 'hol-lumpia': 'Also on many American tables', 'hol-gumbo': 'Also on many American tables',
      'hol-macaroni-pie': 'Also on many American tables',
    },
    order: ['The bird', 'Other centerpieces', 'Vegetarian centerpieces', 'Appetizers', 'Stuffing and dressing', 'Potatoes and sweet potatoes', 'Vegetables', 'Southern table', 'Bread, sauce, and salad', 'Pies and sweets', 'Drinks', 'Also on many American tables', 'The day after'],
  },
  Nowruz: { remove: ['hol-steamed-fish'] }, // a Chinese steamed fish; Nowruz now has Persian mahi
  Passover: { add: [['The seder table', ['hol-roasted-asparagus']]] },
  Ramadan: { add: [['To open the meal', ['lentilsoup']]] },
  Iftar: { add: [['To open the meal', ['lentilsoup']], ['The table', ['hol-lamb-kofta']]] },
  Diwali: { add: [['Savory', ['hol-samosas']]] },
  "Father's Day": { add: [['The plate', ['hol-grilled-bbq-chicken', 'cheeseburger']], ['On the side', ['hol-potato-salad', 'hol-baked-beans', 'hol-coleslaw', 'hol-corn-on-the-cob']]] },
  'Cinco de Mayo': { add: [['The table', ['hol-tamales', 'hol-pozole', 'fish-tacos']]] },
  'Fourth of July': { add: [['From the grill', ['cheeseburger']]] },
  "Valentine's Day": { add: [['The plate', ['seafood-linguine', 'risotto']]] },
  'Spring meals': { add: [['From the market', ['hol-roasted-asparagus', 'lemonsalmon', 'hol-strawberry-shortcake']]] },
  "New Year's": { order: ['To start', 'The pot', 'Around the world'] },
};

function curate(menus) {
  const out = {};
  for (const [name, groups] of Object.entries(menus)) {
    const rule = CURATION[name] || {};
    const removed = new Set(rule.remove || []);
    const moved = rule.move || {};
    let sections = groups.map(([title, ids]) => [title, ids.filter((id) => !removed.has(id) && !moved[id])]);
    const place = (section, id) => {
      let group = sections.find(([title]) => title === section);
      if (!group) { group = [section, []]; sections.push(group); }
      if (!sections.some(([, ids]) => ids.includes(id))) group[1].push(id);
    };
    for (const [id, section] of Object.entries(moved)) if (groups.some(([, ids]) => ids.includes(id))) place(section, id);
    for (const [section, ids] of rule.add || []) for (const id of ids) place(section, id);
    // One recipe listed once per occasion, in its first section.
    const seen = new Set();
    sections = sections.map(([title, ids]) => [title, ids.filter((id) => !seen.has(id) && seen.add(id))]).filter(([, ids]) => ids.length);
    if (rule.order) sections.sort((a, b) => (rule.order.indexOf(a[0]) + 1 || 99) - (rule.order.indexOf(b[0]) + 1 || 99));
    out[name] = sections;
  }
  return out;
}

export const occasionMenus = curate(attachSections(baseMenus, [...moreHolidayRecipes, ...restHolidayRecipes, ...classicHolidayRecipes]));

export function occasionMenuIds(name) {
  return (occasionMenus[name] || []).flatMap(([, ids]) => ids);
}
