const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname,'../src/theme/tokens.ts'),'utf8');
const themes = Object.fromEntries([...source.matchAll(/export const (lightColors|darkColors) = \{([\s\S]*?)\} as const;/g)].map(m=>[m[1],Object.fromEntries([...m[2].matchAll(/(\w+): '(.*?)'/g)].map(v=>[v[1],v[2]]))]));
function rgb(hex) { assert.match(hex,/^#[\da-f]{6}$/i); return hex.slice(1).match(/../g).map(n=>parseInt(n,16)); }
function luminance(v) { return v.map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4).reduce((sum,n,i)=>sum+n*[0.2126,0.7152,0.0722][i],0); }
function ratio(a,b) { const x=luminance(a),y=luminance(b); return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05); }
function composite(fill,base) { const [r,g,b,a]=fill.match(/[\d.]+/g).map(Number); return [r,g,b].map((n,i)=>n*a+base[i]*(1-a)); }
const pairs = [
  ['text','background'], ['text','surface'], ['textMuted','background'], ['textMuted','surface'], ['textMuted','surfaceSoft'],
  ['accent','accentSoft'], ['onAccent','accentFill'], ['onCta','cta'], ['washInk','wash'], ['washInk','washEnd'],
  ['washMuted','wash'], ['washMuted','washEnd'], ['wash','lime'], ['gold','background'], ['gold','goldSoft'],
  ['error','errorSoft'], ['warning','warningSoft'], ['success','successSoft'], ['onAccent','error'], ['text','accentSoft'], ['text','goldSoft'], ['text','successSoft'], ['text','warningSoft'], ['accent','background'], ['accent','surface'], ['textMuted','accentSoft'], ['gold','surface'], ['success','background'], ['warning','background'],
];
for (const [name,colors] of Object.entries(themes)) {
  test(name+' primary text, states and actions meet 4.5:1', () => {
    for (const [fg,bg] of pairs) assert.ok(ratio(rgb(colors[fg]),rgb(colors[bg]))>=4.5,fg+' / '+bg+' '+ratio(rgb(colors[fg]),rgb(colors[bg])).toFixed(2));
  });
  test(name+' strong glass stays readable over bright and dark imagery', () => {
    for (const base of [[0,0,0],[255,255,255]]) {
      const chrome=composite(colors.glassStrong,base);
      for(const fg of ['text','textMuted','accent']) assert.ok(ratio(rgb(colors[fg]),chrome)>=4.5,fg+' chrome');
      for(const surface of ['clearDarkStrong','glassDarkStrong']) assert.ok(ratio(rgb(colors.washInk),composite(colors[surface],base))>=4.5,'light text '+surface);
    }
  });
}
test('both schemes use exactly the same token names',()=>assert.deepEqual(Object.keys(themes.lightColors).sort(),Object.keys(themes.darkColors).sort()));
