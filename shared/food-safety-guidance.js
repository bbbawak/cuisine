const FDA='https://www.fda.gov/food/buy-store-serve-safe-food/safe-food-handling';
const LEFTOVERS='https://ask.fsis.usda.gov/article/How-do-I-handle-leftovers-safely/';
const RICE='https://www.gov.uk/government/publications/home-food-fact-checker/home-food-fact-checker';
export function foodSafetyGuidance(recipe={}) {
 const foods=(recipe.ingredients||[]).map(row=>`${row.name||''} ${row.note||''}`);const raw=foods.filter(text=>!/\b(stock|broth|bouillon|cubes?|cooked|smoked|canned)\b/i.test(text)).join(' ');const cards=[];
 if(/\b(chicken|turkey|duck)\b/i.test(raw))cards.push({title:'Check poultry doneness',body:'Check the thickest part with a food thermometer: poultry needs 74°C / 165°F. Keep the probe away from bone.',source:FDA});
 if(/\b(ground|minced?|mince)\b.*\b(beef|pork|lamb)\b|\b(beef|pork|lamb)\b.*\b(ground|minced?|mince)\b/i.test(raw))cards.push({title:'Check ground-meat doneness',body:'Ground beef, pork and lamb need 71°C / 160°F in the center; color alone is not a reliable check.',source:FDA});
 if(/\b(salmon|cod|tilapia|white fish|tuna)\b/i.test(raw))cards.push({title:'Check fish doneness',body:'Check fin fish with a food thermometer for 63°C / 145°F. Opaque flesh that separates readily with a fork is a cooking cue, not a safety guarantee from an image.',source:FDA});
 if(/\b(shrimps?|prawns?|lobsters?|crabs?)\b/i.test(raw))cards.push({title:'Check shellfish doneness',body:'Shrimp, lobster and crab should have pearly, opaque flesh. A photo or visual cue alone cannot verify safety. Discard clams or mussels that remain closed after cooking.',source:FDA});
 const heated=/\b(cook|boil|simmer|fry|bake|roast|steam|grill|poach|heat|toast)\b/i.test((recipe.steps||[]).join(' '));
 const rice=foods.some(text=>/\brice\b/i.test(text)&&!/\b(noodles?|flour|vinegar|wine)\b/i.test(text));
 const title=String(recipe.title||'');
 const eggCustard=/\b(pie|tart|custard|flan|cheesecake)\b/i.test(title)&&/\beggs?\b/i.test(raw);
 // A recipe that already carries its own storage line does not also get the universal leftover card.
 if(recipe.storageGuidance?.length)return cards;
 if(eggCustard)cards.push({title:'Refrigerate this egg filling',body:'The filling contains egg, so treat the finished dish as perishable. Refrigerate it within two hours (one hour above 32°C / 90°F) and keep it cold. Serve it cooled. This is general U.S. FDA handling for perishable food, not a reason to reheat a custard pie to poultry temperature.',source:FDA});
 else if(heated&&rice)cards.push({title:'Store and reheat rice',body:'Cool cooked rice quickly, ideally within one hour. Refrigerate, use within 24 hours, and reheat only once until steaming throughout. This is UK Food Standards Agency guidance.',source:RICE});
 else if(heated)cards.push({title:'Store cooked leftovers',body:'Refrigerate promptly in shallow containers, within two hours (one hour above 32°C / 90°F). Keep the fridge at 4°C / 40°F or colder. USDA guidance is to use refrigerated cooked leftovers within 3–4 days; reheat cooked meat, poultry, and mixed leftovers to 74°C / 165°F.',source:LEFTOVERS,additionalSource:FDA});
 else cards.push({title:'Keep perishable ingredients chilled',body:'Keep perishable ingredients at 4°C / 40°F or colder and refrigerate prepared food within two hours. Follow ingredient use-by instructions. This cold preparation has no reheating method specified.',source:FDA});
 return cards;
}
