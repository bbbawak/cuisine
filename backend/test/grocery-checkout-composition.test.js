import {readAmount} from '../../shared/grocery-merge.js';
import fs from 'node:fs';import assert from 'node:assert/strict';import ts from 'typescript';import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';
function render(items){
 const source=fs.readFileSync(new URL('../../src/features/plan/GroceryList.tsx',import.meta.url),'utf8');
 const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.React,esModuleInterop:true}}).outputText;
 const checkout=()=>React.createElement('div',{'data-checkout':'true'},'Shop groceries');
 const primitive=tag=>({children})=>React.createElement(tag,null,children);
 const mocks={'react':React,'react-native':{View:primitive('div'),Text:primitive('span'),TextInput:primitive('input'),Pressable:primitive('button'),StyleSheet:{create:styles=>styles}},'expo-router':{useRouter:()=>({push:()=>{}})},'../../../shared/grocery-merge':{readAmount},'../../../shared/recipe-links':{recipeHref:id=>'/recipe/'+id},'@/lib/shopping':{editShoppingQuantity:items=>items},'@/lib/pantry':{foodGroup:()=> 'Other'},'@/features/pantry/IngredientLink':{IngredientLink:()=>null},'@/lib/marks':{IngredientMark:()=>null},'@/theme/ThemeProvider':{useTheme:()=>({colors:{}})},'@/features/plan/GroceryCheckout':{GroceryCheckout:checkout}};
 const loaded={exports:{}};new Function('require','module','exports',compiled)(name=>{assert.ok(name in mocks,'Unexpected dependency '+name);return mocks[name];},loaded,loaded.exports);
 return renderToStaticMarkup(React.createElement('div',null,React.createElement(loaded.exports.GroceryList,{items,currency:'USD',onChange:()=>{},onRemove:()=>{}}),React.createElement(checkout)));
}
describe('grocery page composition',()=>{
 it('renders store selection once when the page owns checkout',()=>{assert.equal((render([{id:'beans',name:'Kidney beans',amount:'3.75 cup',done:false}]).match(/data-checkout=/g)||[]).length,1);});
 it('keeps the empty list message without inserting another checkout',()=>{const html=render([]);assert.match(html,/shopping list is empty/);assert.equal((html.match(/data-checkout=/g)||[]).length,1);});
});

it('adds fractions rather than their numerators and withholds unknown totals',()=>{
 const rows=[{id:'a',name:'Beans',amount:'1/2 cup',done:false},{id:'b',name:'Beans',amount:'⅜ cup',done:false}];
 assert.match(render(rows),/buy 0.875 cup in total/);
 const unknown=[{id:'c',name:'Milk',amount:'',done:false},{id:'d',name:'Milk',amount:'2',done:false}];
 assert.match(render(unknown),/review quantities/);
 assert.doesNotMatch(render(unknown),/buy 2 in total/);
});
