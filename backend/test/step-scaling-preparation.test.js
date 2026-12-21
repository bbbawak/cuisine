import assert from 'node:assert/strict';
import { scaleStepText } from '../../shared/step-text.js';
const ingredients=[{name:'Canned kidney beans',amount:'3',unit:'cup'},{name:'Canned maize kernels',amount:'2',unit:'cup'},{name:'Water',amount:'1',unit:'cup'}];
describe('method quantities with ingredient preparation words',()=>{
 it('scales the beans in the observed Githeri method, alongside maize and water',()=>{assert.equal(scaleStepText('Stir in 3 cups drained, rinsed canned kidney beans, 2 cups drained canned maize kernels, and 1 cup water.',ingredients,1.25),'Stir in 3¾ cups drained, rinsed canned kidney beans, 2½ cups drained canned maize kernels, and 1¼ cup water.');});
 it('does not associate a measure with a later ingredient across a new instruction',()=>{assert.equal(scaleStepText('Add 2 tbsp water then stir in oil.',[{name:'Oil',amount:'1',unit:'tbsp'}],2),'Add 2 tbsp water then stir in oil.');});
 it('associates a measure with the nearest ingredient, independent of list order',()=>{assert.equal(scaleStepText('Warm 2 tbsp oil and add salt.',[{name:'Salt',amount:'1',unit:'tbsp'},{name:'Oil',amount:'2',unit:'tbsp'}],1.25),'Warm 2½ tbsp oil and add salt.');});
 it('leaves temperatures, duration and unstated amounts unchanged',()=>{assert.equal(scaleStepText('Heat at 180 C for 20 minutes. Add kidney beans to taste.',ingredients,2),'Heat at 180 C for 20 minutes. Add kidney beans to taste.');});
 it('does not cross a comma followed by a new cooking instruction',()=>{for(const text of ['Add 2 tbsp water, gently stir in oil.','Measure 2 tbsp water, slowly pour in oil.'])assert.equal(scaleStepText(text,[{name:'Oil',amount:'1',unit:'tbsp'}],2),text);});

});
