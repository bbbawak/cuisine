import assert from 'node:assert/strict';
import {rankPantryRecipes,pantryReadiness} from '../../shared/pantry-match.js';
import {recipeFitsRequest,recipeRequest} from '../../shared/recipe-memory.js';
import {submittedDishHit,unstoredDishSuggestion,dishDestination} from '../../shared/dish-suggestions.js';
import {parseSearchIntent,searchCatalog} from '../../shared/catalog-search.js';
import {allergenNames} from '../../shared/recipe-quality.js';
import {fitsDiet} from '../../shared/recipe-filters.js';
import {postFoodTags,postMatchesSearch} from '../../shared/post-food-tags.js';
import {saveOwnedRecipe,emptyLibrary} from '../creator-library.js';
import {recipes} from '../data.js';

describe('reported recipe and discovery workflows',()=>{
 it('retains partial quantities and computes the precise grocery shortfall',()=>{
  const recipe={id:'rice',title:'Rice',servings:1,ingredients:[{name:'Rice',amount:'200',unit:'g'}]};
  const ranked=rankPantryRecipes([recipe],[{name:'Rice',amount:'100',unit:'g'}]);
  assert.equal(ranked.length,1);assert.equal(ranked[0].readiness.ready,false);assert.equal(ranked[0].readiness.missing[0].amount,100);
  assert.equal(rankPantryRecipes([recipe],[{name:'Tomato',amount:'100',unit:'g'}]).length,0);
 });
 it('keeps country identity and applies diet/time checks before cached recipe reuse',()=>{
  const recipe={privacy:'public',cuisine:'Cameroon',minutes:40,ingredients:[{name:'Crayfish',amount:'2',unit:'tbsp'}],steps:['Simmer for 40 minutes.']};
  assert.equal(recipeFitsRequest(recipe,recipeRequest('Egusi',{place:'Nigeria'})),false);
  assert.equal(recipeFitsRequest(recipe,recipeRequest('Egusi',{place:'Cameroon',diet:'vegetarian'})),false);
  assert.equal(recipeFitsRequest(recipe,recipeRequest('Egusi',{place:'Cameroon',minutes:14})),false);
  assert.notEqual(recipeRequest('Egusi',{minutes:14}).key,recipeRequest('Egusi',{minutes:40}).key);
 });
 it('submits exact names and aliases but keeps natural meal/time queries as filtered searches',()=>{
  const hit={id:'corn',name:'Corn Chaff',aliases:['cinrnchaff'],recipeId:'cornchaff',countryCodes:['CM']};
  const data={query:'cinrnchaff',didYouMean:'Corn Chaff'};
  assert.equal(submittedDishHit('cinrnchaff',data,[hit]),hit);
  assert.equal(submittedDishHit('cameroon jellof',{query:'cameroon jellof',didYouMean:'Jollof',place:{code:'CM',name:'Cameroon'}},[{id:'jollof',name:'Jollof',countryCodes:['CM']}]),null,'a place qualifier keeps the search filtered');
  assert.equal(dishDestination(hit),'/home/recipe/cornchaff');
  assert.equal(submittedDishHit('breakfast under 10muns',{query:'breakfast under 10muns'},[hit]),null);
  assert.equal(unstoredDishSuggestion('breakfast under 10muns',{results:[],regional:[],related:[]}),null);
  const intent=parseSearchIntent({q:'breakfast under 10muns'});assert.equal(intent.time,10);assert.equal(intent.meal,'breakfast');
 });
 it('uses all public recipe sources for strict breakfast/time matches',()=>{
  const fixture=['catalog','community','generated'].map((source,index)=>({id:String(index),title:'Breakfast eggs',source,privacy:'public',minutes:10,meals:['breakfast'],ingredients:[{name:'Egg',amount:'1',unit:'piece'}],steps:['Cook the egg for 10 minutes.']}));
  fixture.push({...fixture[0],id:'slow',minutes:11});
  const found=searchCatalog(fixture,{q:'breakfast under 10muns'});assert.equal(found.recipes.length,3);assert.ok(!found.recipes.some(item=>item.id==='slow'));
 });
 it('does not invent wheat when rice noodles are shortened to noodles in the method',()=>{
  const recipe={ingredients:[{name:'Rice noodles'}],steps:['Add the noodles.']};
  assert.ok(!allergenNames(recipe).includes('wheat'));assert.equal(fitsDiet(recipe,'gluten-free'),true);
  assert.ok(allergenNames({...recipe,steps:['Add wheat noodles.']}).includes('wheat'));
 });
 it('stores meal tags and cooking notes and keeps private notes owned by their cook',()=>{
  const store=emptyLibrary();const saved=saveOwnedRecipe(store,{personId:'test-cook',name:'Test cook',title:'My eggs',servings:1,minutes:10,cuisine:'Cameroon',meals:['breakfast'],cookingNotes:'Keep the heat low.',ingredients:[{name:'Egg',amount:'1',unit:'piece'}],steps:['Scramble over low heat until set.'],privacy:'private'});
  assert.equal(saved.cookingNotes,'Keep the heat low.');assert.deepEqual(saved.meals,['breakfast']);assert.equal(saved.privacy,'private');
 });
 it('inherits linked recipe tags and filters posts by actual cooking time',()=>{
  const tags=postFoodTags({cuisine:'Nigeria',minutes:10},{cuisine:'Cameroon',minutes:40,meals:['lunch','dinner']});assert.equal(tags.cuisine,'Cameroon');assert.equal(tags.minutes,40);assert.deepEqual(tags.meals,['lunch','dinner']);
  assert.equal(postMatchesSearch({...tags,text:'Egusi'},'dinner under 20 minutes'),false);
  assert.equal(postMatchesSearch({...tags,text:'Egusi'},'dinner under 40 minutes'),true);
  assert.throws(()=>postFoodTags({minutes:-1}),/Cooking time/);
 });
 it('requires fresh reels to have searchable meal, cuisine and time tags',()=>{
  const reel = {requireReelTags:true,video:{url:'/media/videos/test.mp4'}};
  assert.throws(()=>postFoodTags(reel),/before posting a reel/);
  const tags=postFoodTags({...reel,meal:'breakfast',cuisine:'Nigerian',minutes:12});
  assert.equal(postMatchesSearch(tags,'Nigerian breakfast under 15 minutes'),true);
  assert.equal(postMatchesSearch(tags,'Nigerian breakfast under 10 minutes'),false);
  assert.equal(postFoodTags(reel,{meals:['breakfast'],cuisine:'Nigerian',minutes:12}).meal,'breakfast');
 });
 it('includes separate Cameroon Jollof and Egusi recipes in country-specific results',()=>{
  for(const q of ['jollof','egusi']){const found=searchCatalog(recipes,{q,country:'CM'});assert.ok(found.recipes.length);assert.ok(found.recipes.every(recipe=>/cameroon/i.test(recipe.cuisine)));}
 });
});
