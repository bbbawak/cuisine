import assert from 'node:assert/strict';
import { allergyDisclosure,captureAllergySession,allergyMealDecision,allergyScopeReply,allergyReviewReply, allergyRecipeIsScreened, allergyListRequest } from '../../shared/chloe-allergy-session.js';
import { mealTaskCardMatches } from '../../shared/chloe-meal-task.js';
import { emptyChloeSession } from '../../shared/chloe-session.js';
import { localPreferenceIntent } from '../../shared/chloe-local-preferences.js';
describe('Chloe scoped reported allergy guard',()=>{
  it('records explicit first person disclosure, not self-diagnosis or questions',()=>{
    for(const text of ["I’m allergic to peanuts","I'm allergic to peanuts","Chloe, I am allergic to peanuts."]) assert.deepEqual(allergyDisclosure(text)?.keys,['peanuts']);
    for(const text of ['Am I allergic to peanuts?','I might be allergic to peanuts','I am not allergic to peanuts','Can I test whether I am allergic to peanuts?','What are peanut allergy symptoms?']) assert.equal(allergyDisclosure(text),null,text);
  });
  it('keeps standalone temporary scope separate from explicit preference consent',()=>{
    const s=captureAllergySession(emptyChloeSession(),allergyDisclosure("I'm allergic to peanuts"));
    assert.deepEqual(s.allergies,['peanuts']);
    assert.equal(localPreferenceIntent("I'm allergic to peanuts"),null);
    const d=allergyDisclosure("Remember that I'm allergic to peanuts");
    assert.equal(d.remember,true);
    assert.equal(localPreferenceIntent("Remember that I'm allergic to peanuts").kind,'propose-memory');
    assert.equal(localPreferenceIntent("yes",{kind:'memory-confirm',key:'avoid',value:'peanuts'}).kind,'save-memory');
    assert.match(allergyScopeReply(allergyDisclosure("I'm allergic to peanuts")),/haven’t saved a standing preference/);
    assert.match(allergyScopeReply(d),/can’t guarantee an allergy-safe meal/);
  });
  it('retains guest count, removes prior selected preview, and guards next turn with both restrictions',()=>{
    const s=captureAllergySession(emptyChloeSession({activeRecipeId:'old',mealTask:{delegated:true,natural:true,meal:'dinner',servings:5,requestedServings:5,recipeId:'old',options:[{id:'old',title:'Old'}]}}),allergyDisclosure('Two guests are vegetarian and one has a peanut allergy'));
    assert.equal(s.activeRecipeId,'');assert.equal(s.pendingGrocery,null);assert.equal(s.mealTask.recipeId,'');assert.equal(s.mealTask.requestedServings,5);
    let d=allergyMealDecision('pick dinner for me',s);
    assert.ok(d);assert.deepEqual(d.avoid,['peanuts']);assert.ok(d.diets.includes('vegetarian'));
    const recipe={id:'x',title:'Black bean bowl',quality:{status:'published'},meals:['dinner'],minutes:10,ingredients:[{name:'Black beans',amount:'1 cup'}],steps:['Cook beans']};
    assert.equal(mealTaskCardMatches(d,recipe),true);
    assert.equal(mealTaskCardMatches(d,{...recipe,ingredients:[...recipe.ingredients,{name:'Peanut oil',amount:'1 tsp'}]}),false);
    assert.equal(mealTaskCardMatches(d,{...recipe,ingredients:[...recipe.ingredients,{name:'Chicken breast',amount:'1 piece'}]}),false);
    const subsequent=allergyMealDecision('let’s make black bean bowl for dinner',s);assert.ok(subsequent?.avoid.includes('peanuts'));
  });
  it('does not authorize an order or unknown allergen screening, and uncertainty is explicit',()=>{
    const s=captureAllergySession(emptyChloeSession(),allergyDisclosure("I'm allergic to peanuts"));
    for(const text of ['Buy groceries','Go ahead and order it','Add peanut oil to the cart','Checkout','Get the groceries','yes']) assert.equal(allergyMealDecision(text,s),null,text);
    const unknown=captureAllergySession(emptyChloeSession(),allergyDisclosure("I'm allergic to banana"));
    assert.equal(allergyMealDecision('pick dinner for me',unknown),null);
    assert.match(allergyReviewReply,/won’t suggest an unchecked dish or send a purchase/);
    assert.match(allergyReviewReply,/cross-contact/);
  });
  it('permits matching screened-card ingredient and grocery requests but blocks changed revision or checkout',()=>{
    const before=captureAllergySession(emptyChloeSession(),allergyDisclosure("I'm allergic to peanuts"));
    const task={...before.mealTask,status:'ready',recipeId:'x',revision:'r1',servings:4};
    const s={...before,mealTask:task,activeServings:4};
    const recipe={id:'x',revision:'r1',title:'Black bean bowl',quality:{status:'published'},meals:['dinner'],minutes:10,ingredients:[{name:'Black beans',amount:'1 cup'}],steps:['Cook beans']};
    assert.equal(allergyRecipeIsScreened(s,recipe),true);
    for(const wrong of [{...recipe,revision:'r2'},{...recipe,id:'other'},{...recipe,ingredients:[{name:'Peanut oil',amount:'1 tsp'}]}])assert.equal(allergyRecipeIsScreened(s,wrong),false);
    for(const request of ['What ingredients do I need?','Make a grocery list for that','Save the grocery list','Make it six'])assert.equal(allergyListRequest(request,s),true,request);
    for(const request of ['Go ahead and order it','Buy groceries','Checkout','Compare prices','Add peanut oil to the cart'])assert.equal(allergyListRequest(request,s),false,request);
  });

});
