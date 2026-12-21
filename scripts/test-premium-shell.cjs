// Source checks for the approved premium design (ivory, forest green, lime accent; Home, Discover, Plan,
// Community visible on a phone with Studio, Kitchen, and AI Chef one tap away in More).
// These guard against regressions; rendered screenshots are still reviewed separately.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

const files = ['src/kit/TabBar.tsx', 'src/features/menu/ui.tsx', 'src/features/home/HomeScreen.tsx', 'src/features/home/Occasions.tsx', 'src/features/studio/CookingVideoScreen.tsx', 'src/features/community/Botanical.tsx', 'src/kit/Card.tsx', 'src/kit/Motion.tsx', 'src/kit/Sheet.tsx', 'src/theme/tokens.ts', 'src/features/search/SearchScreen.tsx'];
for (const file of files) {
  const output = ts.transpileModule(read(file), { fileName: file, reportDiagnostics: true, compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 } });
  const errors = (output.diagnostics || []).filter((item) => item.category === ts.DiagnosticCategory.Error).map((item) => ts.flattenDiagnosticMessageText(item.messageText, ' '));
  assert.deepEqual(errors, [], `Parse errors in ${file}`);
}

// Tokens: the approved palette.
const tokens = read('src/theme/tokens.ts');
for (const hex of ['#17392C', '#16382A', '#F4F3EE', '#E5EDD8', '#CBE86B', '#5C6A62', '#E4E1D6', '#C4513A']) assert(tokens.includes(hex), `Missing palette color ${hex}`);

// Navigation: Plan and Community stay visible on a phone; every other destination is in More.
const nav = read('src/kit/TabBar.tsx');
const tabs = [...nav.matchAll(/\{ key: '([^']+)', label: '([^']+)', href: '([^']*)', icon:/g)].slice(0, 5).map((match) => match[2]);
assert.deepEqual(tabs, ['Home', 'Discover', 'Plan', 'Community', 'More']);
for (const label of ['Studio', 'Kitchen', 'AI Chef', 'Groceries', 'You']) assert(nav.includes(`label: '${label}'`), `More is missing ${label}`);
assert(nav.includes('sidebarSelected(pathname, item.key)'));
for (const key of ['discover', 'plan', 'kitchen', 'groceries', 'community', 'studio', 'saved', 'occasions', 'ai', 'profile']) assert(nav.includes(`key === '${key}'`), `Missing sidebar selection for ${key}`);
assert(nav.includes('export function WithNavigation'), 'Screens outside the tabs need the same navigation');
assert(read('app/studio/create.tsx').includes('<WithNavigation>'), 'Studio keeps the app navigation');

// Calm page: no patterned wallpaper behind screens.
const backdrop = read('src/features/community/Botanical.tsx');
assert(!/backgroundImage|UTENSILS|Svg/.test(backdrop), 'The page backdrop stays plain');

// Home: one search, the approved heading, one row of chips, the inspired grid.
const home = read('src/features/home/HomeScreen.tsx');
assert.equal((home.match(/<HomeSearch \/>/g) || []).length, 1);
assert(home.indexOf('<HomeSearch />') < home.indexOf('<Discover '), 'Search sits above the food');
assert(home.includes('What are we cooking today?'));
for (const section of ['Discover something delicious', 'Made for this season', 'Explore the world']) assert(home.includes(section), `Home is missing ${section}`);
assert(home.includes('function ChipRow'));
assert.equal((home.match(/label: 'My pantry'/g) || []).length, 1);

// Cooking Mode: continuous progress, tip card from the step's own words, timer ring, terracotta Next.
const cook = read('src/features/menu/RecipeScreen.tsx');
assert(cook.includes('<TimerRing ') && cook.includes('styles.stepTip') && cook.includes('colors.cta'));
const chloe = read('src/features/assistant/ChloeMode.tsx');
assert(chloe.includes('styles.waveInCore') && chloe.includes('onPress={onMicPress}'), 'Chloe Mode shows the waveform inside its voice control');
assert.equal((nav.match(/<Icon name="mic"/g) || []).length, 2, 'Mobile and desktop each have one voice control');
assert(nav.includes('if (wide) return') && nav.includes("href: '/menu'"), 'Both navigation layouts expose the full menu');

// Occasions: the approved header and photo-on-top celebration cards.
const occasions = read('src/features/home/Occasions.tsx');
assert(occasions.includes('Gather. Cook. Celebrate.'));
assert(occasions.includes('Explore by celebration'));

// Studio: AI Edit is wired to the shared instruction planner.
const studio = read('src/features/studio/CookingVideoScreen.tsx');
assert(studio.includes("from '../../../shared/studio-instruction'") && studio.includes('async function runAiEdit'));

// No shouting labels.
// The only capitals are the small seasonal label the approved Home mockup shows ("THANKSGIVING INSPIRATION").
for (const file of files) {
  const caps = (read(file).match(/textTransform: ?'uppercase'/g) || []).length;
  assert(caps <= (file.endsWith('HomeScreen.tsx') ? 1 : 0), `${file} forces uppercase`);
}

// Kept from earlier checks: page insets, image fallbacks, reduced motion, a sheet that fits a phone.
const page = read('src/features/menu/ui.tsx');
assert(page.includes('width < 360 ? 12 : width < 720 ? 16'));
assert(page.includes('<BrandBar />'));
const card = read('src/kit/Card.tsx');
assert(card.includes('accessibilityLabel={`View recipe: ${title}`}'));
assert(card.includes('onError={() => setFailedUrl(imageUrl)}'));
const motion = read('src/kit/Motion.tsx');
assert(motion.includes('if (reduce) scale.setValue(1)'));
const sheet = read('src/kit/Sheet.tsx');
assert(sheet.includes("placement === 'side' && width >= 640"));
assert(sheet.includes('Math.min(360, width - 40)'));
console.log('PASS: approved palette and navigation, plain backdrop, Home/Occasions/Studio layouts, no forced uppercase, image and motion fallbacks.');
