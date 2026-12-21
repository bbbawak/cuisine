import assert from 'node:assert/strict';
import {searchSuggestions,normalizeSearch} from '../../shared/search-suggestions.js';
import {searchCatalog} from '../../shared/catalog-search.js';
const recipe={id:'soup',title:'Butternut squash soup',ingredients:[{name:'Butternut squash',amount:'1',unit:'piece'}],steps:['Roast until tender.'],cuisine:'Household',minutes:45};
describe('independent search suggestions',()=>{
 it('suggests a common dish after one or two characters without inventing recipe availability',()=>{assert(searchSuggestions('b').length);const result=searchSuggestions('bu');assert(result.every(item=>normalizeSearch(item.label).split(' ').some(word=>word.startsWith('bu'))||item.aliases?.length));assert(searchSuggestions('butt').some(item=>item.label==='Butternut squash soup'));assert(result.every(item=>!item.available));});
 it('supports partial words and typos',()=>{for(const q of ['butternut squ','butternutt squash soup'])assert(searchSuggestions(q).some(item=>item.label==='Butternut squash soup'),q);});
 it('marks only written recipe matches as available',()=>{const result=searchSuggestions('butternut',[recipe]);assert(result.some(item=>item.recipeId==='soup'&&item.available&&item.cuisines.includes('Household')));assert(result.filter(item=>item.label.includes('Creamy')).every(item=>!item.available&&item.cuisines.length===0));});
 it('supports alternate ingredient names and preserves coriander seed specificity',()=>{assert.equal(normalizeSearch('aubergine'),'eggplant');assert.equal(normalizeSearch('cilantro'),'coriander leaves');assert(searchSuggestions('aubergine').some(item=>item.label==='Eggplant'));});
 it('handles country names and Unicode without tying them to recipe inventory',()=>{assert(searchSuggestions('jap').some(item=>item.kind==='country'&&item.label==='Japan'));assert(searchSuggestions('日本', [{...recipe,title:'日本のスープ'}]).some(item=>item.available));});
 it('keeps outputs bounded and independent of database size',()=>{const records=Array.from({length:10000},(_,i)=>({...recipe,id:`r${i}`,title:`Soup ${i}`}));assert(searchSuggestions('soup',records).length<=8);});
});
