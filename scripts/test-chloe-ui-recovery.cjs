const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

const read = (path) => readFileSync(path, 'utf8');
const compile = (path) => {
  const { outputText, diagnostics } = ts.transpileModule(read(path), {
    fileName: path, reportDiagnostics: true, compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    },
  });
  assert.deepEqual(diagnostics, []);
  return outputText;
};

test('assistant route waits, reports a failed dispatch, and retries with the same voice request', () => {
  let ready = false;
  let mounted = false;
  let failed;
  let cursor;
  const refs = [];
  const pending = [];
  const calls = [];
  const load = {
    'expo-router': { useLocalSearchParams: () => ({ q: 'test', recipe: '42', voice: '1' }), usePathname: () => '/home/assistant' },
    react: {
      useEffect: (fn) => fn(),
      useRef: (value) => refs[cursor++] ?? (refs[cursor - 1] = { current: value }),
      useState: (initial) => [failed ?? initial, (value) => { failed = value; }],
    },
    'react/jsx-runtime': { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) },
    'react-native': { Text: 'text' },
    '@/features/assistant/openAssistant': { openChloeMode: (request) => { calls.push(request); return mounted; } },
    '@/features/menu/ui': { Page: 'page' },
    '@/kit/Button': { Button: 'button' },
    '@/lib/supabase': { useAuth: () => ({ ready }) },
    '@/theme/ThemeProvider': { useTheme: () => ({ colors: { textMuted: 'muted', error: 'error' } }) },
  };
  const exports = {};
  runInNewContext(compile('app/(tabs)/home/assistant.tsx'), {
    exports, require: (name) => load[name],
    setTimeout: (callback) => pending.push(callback), clearTimeout() {},
  });
  const render = () => {
    cursor = 0;
    return exports.default().props.children.filter(Boolean);
  };
  const button = (nodes) => nodes.find((node) => node.type === 'button').props;
  assert.equal(button(render()).disabled, true);
  assert.equal(pending.length, 0);
  ready = true;
  render();
  pending.shift()();
  const failedNodes = render();
  assert.equal(button(failedNodes).label, 'Try again');
  assert.ok(failedNodes.some((node) => node.props.accessibilityRole === 'alert'));
  mounted = true;
  button(failedNodes).onPress();
  const successNodes = render();
  assert.equal(button(successNodes).label, 'Open Chloe');
  assert.ok(!successNodes.some((node) => node.props.accessibilityRole === 'alert'));
  assert.equal(calls.length, 2);
  assert.ok(calls.every((request) => request.listen && request.text === 'test' && request.recipeId === '42' && request.returnTo.pathname === '/home/assistant'));
});

test('Pantry names typing and retains explicit confirmation', () => {
  const path = 'app/(tabs)/profile/pantry.tsx';
  compile(path);
  assert.match(read(path), /type an update or undo/);
  assert.match(read(path), /<TextInput accessibilityLabel="Type a pantry update"/);
  assert.match(read(path), /label="Confirm" onPress=\{applySentence\}/);
});

test('Market and Dining label external handoffs and MealMe identifies its ZIP requirement', () => {
  const commerce = 'src/features/commerce/CommerceScreen.tsx';
  const mealme = 'src/features/commerce/MealMeDiscoveryPanel.tsx';
  compile(commerce);
  compile(mealme);
  assert.match(read(commerce), /outside retailer; Chloe doesn’t place orders/);
  assert.match(read(commerce), /Open in Google Maps/);
  assert.match(read(commerce), /Chloe doesn’t take orders or reservations/);
  assert.match(read(mealme), /five-digit US ZIP above/);
  assert.match(read(mealme), /places only, not prices, ordering or reservations/);
});
