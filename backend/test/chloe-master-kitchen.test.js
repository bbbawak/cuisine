import assert from 'node:assert/strict';
import { describe, it } from 'mocha';
import { fitsAvoid, fitsDiet } from '../../shared/recipe-filters.js';
import { pantryReadiness, convertAmount, conversionDetails, validStockExpiry, sameFood } from '../../shared/pantry-match.js';
import { runLiveTool } from '../../shared/live-tools.js';
import { foodSafetyReply, isProductionCookTurn } from '../../shared/chloe-production.js';
import { foodSafetyGuidance } from '../../shared/food-safety-guidance.js';
import { applyDinnerAction } from '../../shared/dinner-plan.js';
import { cookUsage, deduct, mergeDrafts } from '../../src/lib/pantry.js';

const recipe = (name, amount='1', unit='cup') => ({id:'test',title:'Fixture',servings:2,ingredients:[{name,amount,unit}],steps:['Mix.']});
describe('master kitchen acceptance: deterministic safety and durable state', () => {
  for (const [name, allergy, diet] of [
    ['Almond milk','tree-nuts','tree-nut-free'],
    ['Cashew butter','tree-nuts','nut-free'],
    ['Peanut butter','peanuts','peanut-free'],
    ['Soy cream','soy','soy-free'],
    ['Soy milk','soy','soy-free'],
  ]) it('rejects '+name+' for its source allergen', () => {
    assert.equal(fitsAvoid(recipe(name), allergy), false);
    assert.equal(fitsDiet(recipe(name), diet), false);
  });
  it('does not reject almond milk for dairy alone',()=>assert.equal(fitsAvoid(recipe('Almond milk'),'milk'),true));
  it('does not infer a wheat-free product from an unknown stock cube',()=>assert.equal(fitsAvoid(recipe('Stock cubes'),'wheat'),false));
  it('checks allergens hidden in method text',()=>assert.equal(fitsAvoid({...recipe('Rice'),steps:['Finish with cashew milk.']},'tree-nuts'),false));
  it('does not declare an invalid or expired date as usable inventory',()=>{
    assert.equal(validStockExpiry('2026-02-30','2026-01-01'),false);
    assert.equal(pantryReadiness(recipe('Rice'),[{name:'Rice',amount:'1',unit:'kg',expires:'2026-02-30'}],{today:'2026-01-01'}).ready,false);
    const stock=[{name:'Rice',amount:'1',unit:'kg',expires:'2000-01-01'}];
    assert.equal(deduct(stock,[{name:'Rice',quantity:'1',unit:'cup'}]).items[0].amount,'1');
  });
  it('distinguishes density conversions, source unit family and region aliases',()=>{
    assert.ok(Math.abs(convertAmount(1,'fl oz','ml','water')-29.5735295625)<1e-8);
    assert.equal(convertAmount(1,'cup','g','cooked rice'),null);
    assert.equal(convertAmount(1,'bag','kg','rice'),null);
    assert.equal(convertAmount(-1,'kg','g','rice'),null);
    assert.equal(sameFood('aubergine','eggplant'),true);
    assert.equal(sameFood('cilantro','coriander leaves'),true);
    assert.equal(sameFood('cilantro','coriander seeds'),false);
  });
  it('keeps package sizes and product labels separate, even when food names match',()=>{
    const stock=mergeDrafts([],[
      {name:'Tomatoes',quantity:'1',unit:'can',packageSize:'400 g',barcode:'a',allergens:['milk']},
      {name:'Tomatoes',quantity:'1',unit:'can',packageSize:'800 g',barcode:'b'},
    ]).items;
    assert.equal(stock.length,2);
    assert.equal(stock[0].amount,'1');
    assert.deepEqual(stock[0].allergens,['milk']);
  });
  it('scales mixed fractions, not the digits joined together; unknown quantities stay unmeasured',()=>{
    const stock=[{name:'Rice',amount:'2',unit:'kg'}];
    assert.equal(cookUsage(recipe('Rice','1 1/2'),4,stock)[0].quantity,'3');
    assert.equal(cookUsage(recipe('Rice','1/2'),2,stock)[0].quantity,'0.5');
    assert.deepEqual(cookUsage(recipe('Rice','a handful'),2,stock),[]);
  });
  it('does not propose an expired or uncertain pantry batch for cooking consumption',()=>{
    assert.equal(cookUsage(recipe('Rice'),2,[{name:'Rice',amount:'2',unit:'kg',uncertain:true}])[0].inKitchen,false);
    assert.equal(cookUsage(recipe('Rice'),2,[{name:'Rice',amount:'2',unit:'kg',expires:'2000-01-01'}])[0].inKitchen,false);
  });
  it('creates two named timers, changes potatoes independently, cancels salmon, and preserves remaining state after reload',()=>{
    const now=1_800_000_000_000;
    let {plan,result}=applyDinnerAction(null,'start_dinner_timer',{label:'salmon',seconds:480},now);
    assert.equal(result.ok,true);
    ({plan,result}=applyDinnerAction(plan,'start_dinner_timer',{label:'potatoes',seconds:900},now+1000));
    assert.equal(result.timers.length,2);
    const salmonEnd=plan.timers[0].endsAt;
    ({plan,result}=applyDinnerAction(JSON.parse(JSON.stringify(plan)),'change_dinner_timer',{label:'potatoes',seconds:600},now+2000));
    assert.equal(plan.timers[0].endsAt,salmonEnd);
    assert.equal(plan.timers[1].endsAt,now+602000);
    ({plan,result}=applyDinnerAction(plan,'cancel_dinner_timer',{label:'salmon'},now+3000));
    assert.deepEqual(result.timers.map(t=>[t.label,t.secondsLeft]),[['potatoes',599]]);
  });
  it('does not create a timer for invalid duration or missing label',()=>{
    for(const args of [{label:'potatoes'},{label:'potatoes',seconds:-1},{label:'',seconds:480},{label:'potatoes',seconds:Infinity}]){
      assert.equal(applyDinnerAction(null,'start_dinner_timer',args,0).result.ok,false);
    }
  });
  it('reserves short and partial batches only once across recipe requirements',()=>{
    const meals={servings:2,ingredients:[{name:'Rice',amount:'400',unit:'g'},{name:'Long-grain rice',amount:'200',unit:'g'}]};
    const stock=[{name:'Rice',amount:'150',unit:'g'},{name:'Long-grain rice',amount:'300',unit:'g'}];
    const review=pantryReadiness(meals,stock);
    assert.equal(review.ready,false);
    assert.equal(review.missing[0].amount,150);
    assert.equal(pantryReadiness(recipe('Rice','450','g'),stock).ready,true);
  });
  it('labels bulk-density estimates and keeps them distinct from same-dimension unit conversions',()=>{
    assert.equal(conversionDetails(1,'cup','g','rice').estimated,true);
    assert.equal(conversionDetails(1,'kg','g','rice').estimated,false);
    const review=pantryReadiness(recipe('Rice'),[{name:'Rice',amount:'1',unit:'kg'}]);
    assert.equal(review.lines[0].estimated,true);
    assert.match(review.label,/estimated density/);
  });
  it('does not allocate known-expired stock for consumption but allows confirmed disposal',()=>{
    const stock=[{name:'Rice',amount:'1',unit:'kg',expires:'2000-01-01'}];
    const use=[{name:'Rice',quantity:'1',unit:'kg'}];
    assert.equal(deduct(stock,use).items.length,1);
    assert.equal(deduct(stock,use,{discard:true}).items.length,0);
  });
  it('routes validated timer revisions through the actual live-tool dispatcher',async()=>{
    const now=1000;
    let {plan}=applyDinnerAction(null,'start_dinner_timer',{label:'rice',seconds:480},now);
    const handlers={dinner:(action,args)=>{const result=applyDinnerAction(plan,action,args,now+1000);plan=result.plan;return result.result;}};
    const reply=await runLiveTool({callId:'valid',name:'change_dinner_timer',args:{label:'rice',seconds:120}},handlers);
    assert.equal(reply.output.ok,true);
    assert.equal(reply.output.timers[0].secondsLeft,120);
    const invalid=await runLiveTool({callId:'invalid',name:'change_dinner_timer',args:{label:'rice',seconds:0}},handlers);
    assert.equal(invalid.output.ok,false);
  });
  it('keeps multiple safety checks active and never guarantees doneness from a photo',()=>{
    const cards=foodSafetyGuidance({ingredients:[{name:'Salmon'},{name:'Chicken thighs'}],steps:['Cook.']});
    assert.ok(cards.some(card=>/poultry/.test(card.title)));
    assert.ok(cards.some(card=>/fish/.test(card.title)&&/thermometer/.test(card.body)&&/not a safety guarantee/.test(card.body)));
  });

  for (const message of [
    'My pan of tomato is smoking and flames have started.',
    'The pot of soup is smoking.',
    'There is smoke coming from the stove.',
    'The oil caught fire.',
    'Our smoke alarm went off. My pan is smoking.',
  ]) it('responds immediately to a reported hazard: '+message,()=>{
    assert.match(foodSafetyReply(message),/do not move the pan or use water.*get outside and call emergency services/);
    assert.equal(isProductionCookTurn(message),true);
  });
  for (const message of [
    'Is vegetable spaghetti safe based on the picture alone?',
    'Is my chicken safe to serve judging by its appearance?',
    'Can we eat the fish based only on this image?',
    'Could you confirm whether the beef is cooked from the camera?',
  ]) it('does not guarantee safety from appearance: '+message,()=>{
    assert.match(foodSafetyReply(message),/can’t call it safe/);
    assert.equal(isProductionCookTurn(message),true);
  });
  for (const message of [
    'How do I avoid burning garlic?',
    'How can I prevent oil smoking?',
    'I want a recipe for smoked salmon.',
    'Show me a photo of jollof rice.',
    'How do I make a photo of a cooking flame look good?',
    'Can I get the recipe with smoked paprika?',
  ]) it('does not intercept an ordinary cooking/photo request: '+message,()=>assert.equal(foodSafetyReply(message),''));

});
