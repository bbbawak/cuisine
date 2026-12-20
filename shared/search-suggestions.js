import { countryNames, cuisinePlace, knownDishNames } from './world.js';
import { exactDishes } from './dish-identity.js';
import { classifications } from './catalog-model.js';
// Editorial vocabulary: names only, no invented recipes, origin claims or popularity scores.
export const DISH_VOCABULARY = [
 {name:'Butternut squash soup',aliases:['squash soup','soupe de courge butternut'],related:['Roasted butternut squash soup','Creamy butternut squash soup','Pumpkin soup','Butternut squash curry']},
 {name:'Roasted butternut squash soup',aliases:[],related:['Butternut squash soup']},
 {name:'Creamy butternut squash soup',aliases:[],related:['Butternut squash soup']},
 {name:'Butternut squash curry',aliases:[],related:['Butternut squash soup']},
 {name:'Pumpkin soup',aliases:['soupe de potiron'],related:['Butternut squash soup']},
 {name:'Tomato soup',aliases:[],related:['Roasted tomato soup']},
 {name:'Eggplant curry',aliases:['aubergine curry'],related:[]},
 {name:'Chicken adobo',aliases:['adobong manok'],related:[]},
 {name:'Lentil soup',aliases:[],related:['Red lentil soup']},
];
export function normalizeSearch(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase().replace(/aubergines?/g,'eggplant').replace(/cilantro/g,'coriander leaves').replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(' ').map(word=>({tomatoes:'tomato',potatoes:'potato',eggs:'egg'}[word]||word)).join(' ');}
function distance(a,b){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=0;i<a.length;i++){const next=[i+1];for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,row[j+1]+1,row[j]+(a[i]===b[j]?0:1)));row=next;}return row[b.length];}
export function suggestionIndex(recipes=[]){
 const rows=new Map();
 const add=(label,kind,aliases=[],recipeId='',cuisine='')=>{const key=`${kind}:${normalizeSearch(label)}`;if(!label||!normalizeSearch(label))return;const old=rows.get(key);const named=String(cuisine||'').trim();rows.set(key,{id:key,label,kind,aliases:[...new Set([...(old?.aliases||[]),...aliases])],recipeId:recipeId||old?.recipeId||'',available:Boolean(recipeId||old?.available),cuisines:[...new Set([...(old?.cuisines||[]),...(named?[named]:[])])]});};
 for(const recipe of recipes){add(recipe.title,'recipe',recipe.aliases||[],recipe.id,recipe.cuisine);for(const item of recipe.ingredients||[])add(item.name,'ingredient');for(const [kind,labels] of Object.entries(classifications(recipe)))for(const label of labels)add(label,kind==='countries'?'country':kind==='cuisines'?'cuisine':kind==='traditions'?'tradition':'region');}
 for(const dish of DISH_VOCABULARY)add(dish.name,'dish',dish.aliases);
 for(const name of knownDishNames())add(name,'dish');
 for(const name of countryNames())add(name==='Congo'?'Republic of the Congo':name,'country');
 for(const name of ['Butternut squash','Pumpkin','Eggplant','Coriander leaves','Rice','Eggs','Tomato','Chicken','Lentils'])add(name,'ingredient');
 return [...rows.values()];
}
// `max` stays 12 for every list a cook sees; a caller that filters the pool afterwards may ask for more.
export function searchSuggestions(query,recipes=[],limit=8,max=12){
 const q=normalizeSearch(query).slice(0,120);if(!q)return [];
 const tokens=q.split(' ').filter(Boolean);
 // These depend on the query, not on the row, so they are worked out once instead of for every name.
 const knownToken=new Map(tokens.map(token=>[token,exactDishes(token).length>0]));
 const placeWord=new Map();const isPlace=(word)=>{let hit=placeWord.get(word);if(hit===undefined){hit=Boolean(cuisinePlace(word));placeWord.set(word,hit);}return hit;};
 const close=(token,word)=>!knownToken.get(token)&&token.length>=4&&word[0]===token[0]&&Math.abs(word.length-token.length)<=2&&distance(token,word)===1;
 const score=(name,kind)=>{const n=normalizeSearch(name);if(n===q)return 0;const words=n.split(' ');if(n.startsWith(q)&&(kind==='country'||q.includes(' ')||!(isPlace(words[0])&&words[0].startsWith(q)&&words[0]!==q)))return 1;if(words.some(w=>w.startsWith(q)&&!isPlace(w)))return 3;if(tokens.length&&tokens.every(token=>words.some(word=>(word.startsWith(token)&&!isPlace(word))||close(token,word))))return 4;return 100;};
 const ranked=suggestionIndex(recipes).map(item=>({...item,score:Math.min(...[item.label,...item.aliases].map((name)=>score(name,item.kind)))})).filter(item=>item.score<100).sort((a,b)=>a.score-b.score||Number(b.available)-Number(a.available)||({recipe:0,dish:1,ingredient:2,cuisine:3,tradition:4,region:5,country:6}[a.kind]??7)-({recipe:0,dish:1,ingredient:2,cuisine:3,tradition:4,region:5,country:6}[b.kind]??7)||a.label.localeCompare(b.label));
 const seen=new Set();return ranked.filter(item=>{const key=normalizeSearch(item.label);if(seen.has(key))return false;seen.add(key);return true;}).slice(0,Math.min(max,limit));
}
export function relatedSearchNames(query){const q=normalizeSearch(query);const dish=DISH_VOCABULARY.find(d=>normalizeSearch(d.name)===q||d.aliases.some(a=>normalizeSearch(a)===q));return dish?.related||[];}
