const plain = (message) => String(message || '').toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
const ASKS_AHEAD = /\b(?:how (?:do|can|should) (?:i|we|you) (?:avoid|prevent|keep|not)|what if|in case|prevent|avoid|recipe for|roasted|burnt ends|no allerg|not allergic)\b/;

// USFA cooking fire guidance: https://www.usfa.fema.gov/prevention/home-fires/prevent-fires/cooking/
export const FIRE_REPLY = 'Stop cooking and switch off the heat if you can do so safely. For a small pan grease fire, slide a lid over it if safe and leave it covered until cool; do not move the pan or use water. For an oven or microwave fire, keep the door shut. If there is spreading fire or you cannot safely control it, get outside and call emergency services.';

/**
 * Fixed first-aid and fire words, said at once in chat and voice, before any lookup or model reply.
 * Standard U.S. first-aid advice, written from general knowledge. A qualified person should review it before release.
 */
export function emergencyReply(message) {
  const text = plain(message);
  // A spicy mouth is not a fire.
  if (!text || text.split(' ').length > 40 || ASKS_AHEAD.test(text) || /\b(?:mouth|tongue) (?:is |feels )?(?:on fire|burning)\b/.test(text)) return '';
  if (/\bchoking\b|\bcan(?:'t|not) breathe\b/.test(text)) return 'Call 911 now if they can’t cough, speak or breathe. Give 5 firm back blows between the shoulder blades, then 5 belly thrusts, and repeat until it clears. For a baby under one, use chest thrusts, not belly thrusts. If they can still cough, let them keep coughing.';
  if (/\banaphyla\w*|\b(?:allergic reaction|throat (?:is )?(?:closing|swelling|tight)|(?:face|lips|tongue) (?:is |are )?swelling)\b/.test(text)) return 'Stop eating it. If breathing is hard, or the face, lips or throat are swelling, use an epinephrine injector now if there is one, then call 911, even if it starts to feel better. Don’t wait to see if it passes.';
  if (/\b(?:swallowed|drank|ate) (?:some |the )?(?:bleach|cleaner|detergent|poison|chemical\w*)\b|\bpoisoned\b/.test(text)) return 'Call Poison Control now at 1-800-222-1222. Call 911 instead if they are unconscious, having a seizure or struggling to breathe. Don’t make them vomit.';
  if (/\b(?:fire|flames?)\b/.test(text) && /\b(?:there(?:'s| is| are)|on fire|caught fire|(?:grease|oil|kitchen|stove|oven|pan) (?:is )?(?:on )?fire|fire (?:in|on|is|started|spreading)|started a fire|in flames)\b/.test(text)) return FIRE_REPLY;
  if (/\b(?:burn(?:ed|t)?|scald(?:ed)?) (?:myself|(?:my|his|her|their) (?:\w+ )?(?:hands?|arms?|fingers?|wrist|foot|feet|legs?|face|palm|thumb))\b|\b(?:hot|boiling) (?:oil|water) (?:on|splashed|spilled on) (?:me|my)\b/.test(text)) return 'Turn off the heat, then hold the burn under cool running water for at least 10 minutes. Take off rings or tight things near it. Don’t use ice, butter or oil. Cover it loosely with a clean, dry cloth. Get medical care for a burn that is large, deep, or blistering on the face, hands or feet. Call 911 if it is severe.';
  if (/\b(?:cut|sliced|stabbed) (?:myself|(?:my|his|her|their) (?:\w+ )?(?:hands?|fingers?|thumb|palm|arm|wrist))\b|\bbleeding\b/.test(text)) return 'Put the knife down and press a clean cloth firmly on the cut. Keep pressing without lifting it to check. Call 911 if blood is spurting or won’t slow down. Get medical care if it is deep, gaping or numb. Throw away any food that got blood on it.';
  const burning = text.match(/\b(?:my|the|this) ((?:[a-z]+ ){0,2}[a-z]+) (?:is|are) (?:burning|scorching)\b/);
  if (burning && !/\b(?:burner|candle|eyes?|skin|throat|stomach|hand|calories)\b/.test(burning[1])) return `Turn off the heat and move the pot to a cool burner. Don’t stir or scrape the bottom. Spoon the unburned part of the ${burning[1]} into a clean pan and taste it. If it tastes burnt, start again. If you see flames, cover it with a lid and never use water.`;
  return '';
}
