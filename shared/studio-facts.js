// A transcript is evidence of what was said, not proof of a cooking fact.
export function recordingCommand(text) {
  const words = String(text || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^cuisine (pause|continue|resume)$/.test(words)) return words.endsWith('pause') ? 'pause' : 'continue';
  return null;
}
export function shortCookingLabel(value) {
  const units={tablespoon:'tbsp',tablespoons:'tbsp',teaspoon:'tsp',teaspoons:'tsp',minutes:'min',minute:'min'};
  const numbers={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10};
  return String(value).replace(/^\s*(?:i am|i’m|i'm)\s+/i,'').replace(/^adding\b/i,'Add').replace(/^pouring\b/i,'Pour').replace(/^stirring\b/i,'Stir').replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)(?=\s+(?:tablespoons?|teaspoons?|minutes?)\b)/gi,word=>String(numbers[word.toLowerCase()])).replace(/\b(tablespoons?|teaspoons?|minutes?)\b/gi,word=>units[word.toLowerCase()]).trim().slice(0,80);
}
export function spokenLabels(captions = []) {
  return captions.filter(line => !recordingCommand(line.text)).filter(line => /\b(add|adding|pour|pouring|stir|stirring|cook|cooking|bake|baking|simmer|simmering|fry|frying|mix|mixing|boil|boiling)\b/i.test(line.text)).slice(0, 8).map(line => ({
    kind: 'step', text: shortCookingLabel(line.text),
    start: Number(line.start), end: Number(line.end), source: 'speech', confirmed: false,
  }));
}
export function labelReview(labels = []) {
  return labels.map((label, index) => ({label,index})).filter(({label}) => label.confirmed !== true);
}
export function studioDraft({ clips, recipe, caption, template, audience, labels, craft, skipped, title, questions, foodTags }) {
  return { version: 2, clips: clips.map(clip => ({...clip,url:''})), recipeId: recipe?.id || '', recipe: recipe || null, caption, template, audience, labels, craft, skipped, title, questions, foodTags, savedAt: new Date().toISOString() };
}
