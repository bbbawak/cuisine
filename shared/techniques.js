// Written technique help for Cook Mode and the hands-free chef. Plain words, no media is implied: there is no clip for these,
// and nothing here claims to show one. Each entry says what to do, what "ready" looks like, and a safety note where one matters.
// Doneness for meat, poultry, fish and eggs is never judged by looks. Those entries point at a thermometer instead.

export const TECHNIQUES = [
  { id: 'saute', name: 'sauté', aliases: ['saute', 'sauteing', 'sautéing', 'sauté', 'sautee'], how: 'Cook small pieces in a little hot oil over medium-high heat. Keep them moving by stirring or tossing so they brown and do not burn.', ready: 'The pieces are lightly browned and tender, and onions look soft and see-through.', safety: 'Hot oil spits. Pat wet food dry first and keep a lid within reach.' },
  { id: 'simmer', name: 'simmer', aliases: ['simmer', 'simmering'], how: 'Hold the liquid just under a boil. Small bubbles should rise slowly and break the surface now and then. If it starts to roll, turn the heat down.', ready: 'The recipe time has passed and the food is tender. Taste or test it rather than trusting the clock.', safety: '' },
  { id: 'boil', name: 'boil', aliases: ['boil', 'boiling', 'rolling boil'], how: 'Heat the liquid until large bubbles break the surface all the time. Add food only when the recipe says to.', ready: 'A rolling boil keeps bubbling when you stir it.', safety: 'Steam and splashes burn. Lift the lid away from your face.' },
  { id: 'sear', name: 'sear', aliases: ['sear', 'searing'], how: 'Put food on a very hot, lightly oiled pan and leave it alone until a brown crust forms and it lifts away easily. Pat the surface dry first.', ready: 'A deep brown crust and the food releases from the pan without tearing.', safety: 'Searing browns the outside only. Check meat, poultry and fish with a thermometer, not by color.' },
  { id: 'fold', name: 'fold', aliases: ['fold', 'folding'], how: 'Add a light mixture to a heavy one with a wide spatula. Cut down through the middle, sweep along the bottom and bring it up over the top, turning the bowl a little each time.', ready: 'No streaks are left, and the mixture is still airy.', safety: '' },
  { id: 'knead', name: 'knead', aliases: ['knead', 'kneading'], how: 'Push the dough away with the heel of your hand, fold it back toward you, turn it a quarter turn, and repeat.', ready: 'The dough is smooth and springs back slowly when you press it with a finger.', safety: '' },
  { id: 'deglaze', name: 'deglaze', aliases: ['deglaze', 'deglazing'], how: 'After browning food, pour a little liquid into the hot pan and scrape the brown bits off the bottom with a spoon as it bubbles. Those bits flavor the sauce.', ready: 'The pan bottom is clean and the liquid has picked up the brown color.', safety: 'Liquid on a hot pan spits and steams. Pour slowly and stand back a little.' },
  { id: 'blanch', name: 'blanch', aliases: ['blanch', 'blanching'], how: 'Drop the food into boiling water for a short time, usually one to three minutes, then move it straight into ice water to stop the cooking.', ready: 'The color is bright and the food is slightly tender but still firm.', safety: 'Boiling water scalds. Lower food in with a spoon so it does not splash, and drain with the pot tilted away from you.' },
  { id: 'temper', name: 'temper', aliases: ['temper', 'tempering'], how: 'To keep eggs from scrambling, whisk a small amount of the hot liquid into them first. Then pour the warmed eggs back into the pot while stirring.', ready: 'The mixture is smooth with no cooked egg pieces.', safety: 'Dishes with eggs still need to reach a safe temperature. Follow the recipe for that.' },
  { id: 'whisk', name: 'whisk', aliases: ['whisk', 'whisking'], how: 'Beat quickly with a wire whisk, in circles or back and forth, until the mixture is smooth or has turned airy.', ready: 'The mixture looks even, with no lumps or streaks.', safety: '' },
  { id: 'marinate', name: 'marinate', aliases: ['marinate', 'marinating', 'marinade'], how: 'Coat the food in the seasoned liquid or paste, cover it, and leave it for the time in the recipe. Raw meat, poultry and fish go in the refrigerator.', ready: 'The time in the recipe has passed.', safety: 'Do not use marinade that touched raw meat as a sauce unless you boil it first. Wash the dish and your hands after raw meat.' },
  { id: 'braise', name: 'braise', aliases: ['braise', 'braising'], how: 'Brown the food first, then cook it slowly with a lid on in a small amount of liquid over low heat until it is very tender.', ready: 'A fork goes in with no resistance. For meat and poultry, also check the temperature with a thermometer.', safety: 'Check meat and poultry with a thermometer.' },
  { id: 'reduce', name: 'reduce', aliases: ['reduce', 'reducing', 'reduction'], how: 'Simmer uncovered so water evaporates and the liquid thickens and gets stronger in flavor.', ready: 'The sauce coats the back of a spoon, and a line drawn through it stays open for a moment.', safety: 'Hot liquid splashes as it thickens. Stir with a long spoon and keep your face back.' },
  { id: 'caramelize', name: 'caramelize', aliases: ['caramelize', 'caramelise', 'caramelizing', 'caramelising'], how: 'Cook slowly over medium-low heat, stirring now and then, until the natural sugars turn golden brown. Onions often take thirty to forty-five minutes. High heat burns them instead.', ready: 'Deep golden brown and sweet, not bitter.', safety: 'Hot sugar sticks and burns badly. Never touch it, and keep children away from the stove.' },
  { id: 'toast', name: 'toast spices', aliases: ['toast', 'toasting', 'dry roast', 'dry toast'], how: 'Warm whole spices or nuts in a dry pan over medium heat, stirring for one to two minutes. Take them out as soon as they smell strong.', ready: 'A strong smell and slightly darker color.', safety: 'They burn within seconds past ready, so do not walk away.' },
  { id: 'sweat', name: 'sweat', aliases: ['sweat', 'sweating'], how: 'Cook chopped vegetables in a little fat over low heat, often with a lid on, until they soften without browning.', ready: 'The vegetables are soft and see-through with no brown edges.', safety: '' },
  { id: 'dice', name: 'dice', aliases: ['dice', 'dicing', 'diced'], how: 'Cut into even cubes, about a half centimeter to one centimeter on each side, so they cook in the same time. Use a stable board and a sharp knife, and curl your fingertips back.', ready: 'The pieces are the same size.', safety: 'Keep fingertips tucked and the board from sliding.' },
  { id: 'mince', name: 'mince', aliases: ['mince', 'mincing', 'minced'], how: 'Chop into very small pieces, smaller than diced. Rock the knife over the pile and gather it back together until it is fine.', ready: 'Pieces are about the size of a grain of rice or smaller.', safety: 'Curl your fingertips back and keep the tip of the knife on the board. Use a damp cloth under the board so it does not slide.' },
  { id: 'steam', name: 'steam', aliases: ['steam', 'steaming'], how: 'Put food in a basket above a little boiling water, cover it, and keep the water simmering without touching the food.', ready: 'The food is tender when you pierce it with a knife tip.', safety: 'Open the lid away from you. Steam burns. Keep an eye on the water level.' },
  { id: 'roast', name: 'roast', aliases: ['roast', 'roasting'], how: 'Cook in the oven in dry heat. Spread food in a single layer so it browns and does not steam. Turn it once if the recipe says to.', ready: 'Browned at the edges and tender inside. Check meat and poultry with a thermometer.', safety: 'Needs an oven. Check meat and poultry with a thermometer, not by color.' },
  { id: 'fry', name: 'fry', aliases: ['fry', 'frying', 'deep fry', 'shallow fry', 'pan fry', 'pan-fry'], how: 'Cook in hot oil. Dry the food first and add it carefully so the oil does not splash. Do not crowd the pan, so the oil stays hot.', ready: 'Golden brown on the outside. Cut one open to check it, and check meat and fish with a thermometer.', safety: 'Never add water to hot oil, never leave it unattended, and keep a lid nearby to smother a grease fire. Do not use water on it.' },
  { id: 'rest', name: 'rest', aliases: ['rest', 'resting', 'let it rest'], how: 'After cooking, leave meat or baked food alone for the time in the recipe so the juices settle and it firms up. Cover it loosely.', ready: 'The recipe rest time has passed.', safety: 'Resting does not replace reaching a safe temperature.' },
  { id: 'proof', name: 'proof', aliases: ['proof', 'proofing', 'prove', 'let the dough rise'], how: 'Leave shaped or kneaded yeast dough covered in a warm place until it has grown, usually to about double.', ready: 'It has about doubled, and a floured finger leaves a dent that springs back slowly.', safety: '' },
  { id: 'parboil', name: 'parboil', aliases: ['parboil', 'parboiling', 'par boil'], how: 'Boil the food until it is only partly cooked, then drain it and finish it another way, such as roasting or frying.', ready: 'The outside has softened and the center is still firm.', safety: 'Boiling water scalds. Drain with the pot tilted away from you.' },
];

const norm = (value) => String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();

const ALIAS_INDEX = TECHNIQUES.flatMap((technique) => [technique.name, ...technique.aliases].map((alias) => [norm(alias), technique]));

export function findTechnique(name) {
  const key = norm(name).replace(/^(?:to|the|a|an)\s+/, '');
  if (!key) return null;
  const exact = ALIAS_INDEX.find(([alias]) => alias === key);
  return exact ? exact[1] : null;
}

// Techniques that a step names, in the order they appear in the step.
// Everyday words that are also technique names. "Keep the rest of the stock" is not resting, "reduce the heat" is not reducing
// a sauce, and "let the steam escape" is not steaming. A match is dropped when the words around it show the everyday sense.
const EVERYDAY = {
  rest: (before, after) => /^of\b/.test(after) || /\bthe $/.test(before),
  reduce: (before, after) => /^(?:the |your )?(?:heat|flame|temperature|speed|burner|fire|oven)\b/.test(after) || /^(?:it |them )?to (?:low|medium|a low|a gentle|a simmer)\b/.test(after),
  steam: (before, after) => /^(?:escape|escapes|escaping|rises|rise|builds|build|coming|comes|burns)/.test(after) || /\b(?:the|of|any|release|releases|releasing|trap|traps|trapped|hot|letting) $/.test(before),
  toast: (before, after) => !/^(?:the |them|it |until|for |in |over|about|lightly|gently|briefly|on a dry|in a dry)/.test(after) && !/dry $/.test(before),
};

export function techniquesInStep(text) {
  const t = ` ${norm(text)} `;
  const hits = [];
  for (const [alias, technique] of ALIAS_INDEX) {
    const found = (needle) => {
      let from = 0;
      while (true) {
        const at = t.indexOf(needle, from);
        if (at < 0) return -1;
        const before = t.slice(Math.max(0, at - 24), at + 1);
        const after = t.slice(at + needle.length, at + needle.length + 40);
        if (!EVERYDAY[technique.id]?.(before, after)) return at;
        from = at + 1;
      }
    };
    const at = found(` ${alias} `);
    const plural = at < 0 ? found(` ${alias}s `) : -1;
    const pos = at >= 0 ? at : plural;
    if (pos >= 0 && !hits.some((hit) => hit.technique === technique)) hits.push({ technique, at: pos });
  }
  return hits.sort((a, b) => a.at - b.at).map((hit) => hit.technique);
}

// `short` drops the ready cue, never the safety line.
export function techniqueSentence(technique, detail = 'full') {
  return [`To ${technique.name === 'toast spices' ? 'toast spices' : technique.name}: ${technique.how}`, technique.ready && detail !== 'short' ? `Ready when: ${technique.ready}` : '', technique.safety ? `Safety: ${technique.safety}` : ''].filter(Boolean).join(' ');
}
