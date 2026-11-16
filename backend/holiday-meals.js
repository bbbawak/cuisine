/**
 * Course-sensitive holiday tagging. These are editorial course labels, not claims of
 * cultural authenticity or kitchen testing. The holiday browse experience uses
 * occasion tags, while meal searches must not misrepresent dessert as dinner.
 * Explicit author-supplied meals always take precedence.
 */
const drinks = /\b(?:tea|cider|eggnog|coquito|punch|lemonade|latte|hot chocolate)\b/i;
const savoryPudding = /^(?:yorkshire pudding|corn pudding)$/i;
const sweets = /\b(?:pie|pies|cake|cakes|cookies|snickerdoodles|baklava|jamun|kheer|sufganiyot|beignets|ladoo|dessert|crisp|cobbler|pudding|caramel apples|chocolate.covered strawberries|lemon bars|shortcake|sheer khurma|sticky rice cake|sweet rice cake)\b/i;
const side = /\b(?:stuffing|dressing|gravy|relish|chutney|sauce|rolls|biscuits|bread|cornbread|focaccia|salad|slaw|guacamole|butter|dip|deviled eggs|stuffed dates|roasted pumpkin seeds|spring rolls|samosas|latkes|coleslaw|elote)\b/i;
const preparedSide = /^(?:mashed|garlic mashed|parmesan mashed|sour cream mashed|loaded mashed|roast potatoes|roasted baby potatoes|rosemary roasted potatoes|duchess potatoes|hasselback potatoes|twice.baked potatoes|scalloped potatoes|potatoes au gratin|roasted brussels sprouts|glazed carrots|brown sugar glazed carrots|green beans|southern green beans|garlic green beans|green bean casserole|sweet potato (?:casserole|mash|gratin|souffle)|marshmallow sweet potato casserole|pecan streusel sweet potatoes|candied yams|roasted butternut squash|maple roasted sweet potatoes|brown sugar roasted sweet potatoes|honey balsamic brussels sprouts|brussels sprouts with bacon|creamed spinach|creamed corn|southern fried corn|corn pudding|corn casserole|collard greens|collard greens with ham hock|mustard greens|turnip greens|roasted root vegetables|roasted asparagus|roasted cauliflower|cauliflower gratin|broccoli cheese casserole|broccoli rice casserole|broccoli salad|waldorf salad|cranberry spinach salad|strawberry spinach salad|roasted acorn squash|maple roasted acorn squash|butternut squash casserole|braised cabbage|southern cabbage|sauteed mushrooms|wild rice and mushroom casserole|black.eyed peas|lima beans|butter beans|fried okra|potato salad|macaroni salad|corn on the cob|fried sweet plantains|colcannon|applesauce|arroz con gandules|rice and peas)$/i;
const snacks = /^(?:pigs in blankets|buffalo wings|loaded nachos|caramel apples|roasted pumpkin seeds)$/i;

export function classifyHolidayCourse(title) {
  const name = String(title || '').trim();
  // Savory pies are mains even though "pie" usually means a sweet.
  if (/\b(?:pot pie|shepherd'?s pie|cottage pie|macaroni pie)\b/i.test(name)) return 'main';
  if (/\b(?:cheesecake|lava cakes?|macaroons?|maamoul|ladoo|tangyuan|pumpkin roll|chess pie|flourless chocolate cake|blintzes)\b/i.test(name)) return 'dessert';
  if (/\b(?:cheese ball|stuffed mushrooms|obatzda|soft pretzels|pakoras?)\b/i.test(name)) return 'snack';
  if (savoryPudding.test(name)) return 'side';
  if (/^(?:(?:garlic|parmesan|sour cream|loaded) )?mashed potatoes$/i.test(name)) return 'side';
  if (/^(?:fattoush|charoset|baked beans|green beans with potatoes|sweet potato latkes|fried sweet plantains)$/i.test(name)) return 'side';
  if (drinks.test(name)) return 'drink';
  if (sweets.test(name) || /^(?:cinnamon rolls|hot cross buns|pumpkin bread|pumpkin spice latte|candy|gingerbread)/i.test(name)) return 'dessert';
  if (snacks.test(name)) return 'snack';
  if (side.test(name) || preparedSide.test(name) || /^(?:sweet potato (?:casserole|gratin|mash|souffle)|roasted? .*(?:potatoes|vegetables|squash)|cranberry .*(?:relish|sauce)|green beans .*)$/i.test(name)) return 'side';
  return 'main';
}

export function holidayMealTags(title, explicitMeals) {
  if (Array.isArray(explicitMeals) && explicitMeals.length) return explicitMeals;
  const course = classifyHolidayCourse(title);
  if (course === 'drink') return ['drinks'];
  if (course === 'dessert') return ['dessert'];
  if (course === 'side') return ['side'];
  if (course === 'snack') return ['snack'];
  return ['lunch', 'dinner'];
}
