import assert from 'node:assert/strict';
import {recipes} from '../data.js';
import {searchCatalog,parseSearchIntent} from '../../shared/catalog-search.js';
import {fitsDiet} from '../../shared/recipe-filters.js';
const plate=(name,note='')=>({id:'test',diet:['Vegan','Gluten-free'],ingredients:[{name,amount:'1',unit:'piece',note}],steps:['Prepare the listed ingredients.']});
describe('dietary result accuracy',()=>{
 it('excludes named cheeses from vegan even if the recipe label claims vegan',()=>{for(const name of ['Mozzarella','Parmesan','Ricotta','Cheddar','Halloumi','Yoghurt'])assert.equal(fitsDiet(plate(name),'vegan'),false,name);});
 it('excludes shellfish and fish varieties from vegetarian results',()=>{for(const name of ['Lobster','Mussels','Clams','Crab','Cod','Sardines'])assert.equal(fitsDiet(plate(name),'vegetarian'),false,name);});
 it('excludes wheat forms and ambiguous packaged sauces from gluten-free results',()=>{for(const name of ['Burger buns','Breadcrumbs','Tagliatelle','Lasagna sheets','Barley','Soy sauce','Kecap manis','Gochujang','Rolled oats'])assert.equal(fitsDiet(plate(name),'gluten-free'),false,name);});
 it('requires an explicit vegetarian or vegan form for ambiguous curry paste',()=>{assert.equal(fitsDiet(plate('Green curry paste'),'vegetarian'),false);assert.equal(fitsDiet(plate('Vegan green curry paste'),'vegan'),true);});
 it('retains explicitly gluten-free forms without ignoring another wheat ingredient',()=>{assert.equal(fitsDiet(plate('Gluten-free soy sauce'),'gluten-free'),true);assert.equal(fitsDiet(plate('Certified gluten-free oats'),'gluten-free'),true);assert.equal(fitsDiet(plate('Rice flour and wheat bread'),'gluten-free'),false);});
 it('never returns mozzarella for a combined natural-language vegan search',()=>{const result=searchCatalog(recipes,{q:'vegan gluten-free dinner'});assert.ok(result.total>0);assert.equal(result.recipes.some(r=>r.id==='caprese'),false);assert.ok(result.recipes.every(r=>fitsDiet(r,'vegan')&&fitsDiet(r,'gluten-free')));});
 it('does not erase a negated diet when another positive diet is extracted',()=>{const parsed=parseSearchIntent({q:'not vegan vegetarian dinner'});assert.match(parsed.q,/not vegan/);assert.deepEqual(parsed.diets,['vegetarian']);assert.equal(searchCatalog(recipes,{q:'not vegan vegetarian dinner'}).total,0);});
});
