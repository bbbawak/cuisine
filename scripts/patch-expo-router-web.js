const fs = require('fs');
const path = require('path');

const routes = path.join(__dirname, '../node_modules/expo-router/src/getRoutes.ts');
if (!fs.existsSync(routes)) process.exit(0);
const source = fs.readFileSync(routes, 'utf8');
const needle = '    /^\\.\\/\\+html\\.[tj]sx?$/,';
const insert = `${needle}
    // Webpack lists each file twice: once with an extension and once without.
    /^(?!.*\\.[jt]sx?$).+$/,`;
if (source.includes('Webpack lists each file twice')) process.exit(0);
if (!source.includes(needle)) {
  console.warn('expo-router getRoutes.ts changed; route patch skipped');
  process.exit(0);
}
fs.writeFileSync(routes, source.replace(needle, insert));
console.log('patched expo-router web routes');
