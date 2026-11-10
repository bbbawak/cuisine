const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
(async()=>{
 const engine=await import('../shared/pantry-match.js'),display=await import('../shared/quantity-display.js'),links=await import('../shared/recipe-links.js');let stored=[];
 const dependencies={'../../shared/recipe-links':links,'../../shared/quantity-display':display,'../../shared/pantry-match':engine,'@/lib/kitchen':{kitchen:{shop:async()=>stored,pantry:async()=>[],discoveryPrefs:async()=>({assumeStaples:false}),saveShop:async rows=>{stored=rows;}}}};
 const code=ts.transpileModule(fs.readFileSync('src/lib/planGroceries.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;const mod={exports:{}};new Function('require','module','exports',code)(name=>{assert.ok(name in dependencies,name);return dependencies[name];},mod,mod.exports);
 const {quantity,neededFoods,syncPlanGroceries,scaleAmount}=mod.exports;
 for(const [text,value]of[['1/2',.5],['1½',1.5],['⅜',.375],['2⅔',2+2/3]])assert.equal(quantity(text),value,text);
 assert.equal(scaleAmount('⅜','cup',2),'¾');
 const plan=[{id:'fraction-recipe',title:'QA fraction test',day:1,meal:'dinner',ingredients:[{name:'Milk',amount:'⅜',unit:'cup'}]}];
 assert.equal(neededFoods(plan,[],()=>2)[0].amount,'0.75');
 await syncPlanGroceries(plan,()=>2);assert.equal(stored.length,1);assert.equal(stored[0].amount,'¾ cup');assert.equal(stored[0].recipeRefs[0].id,'fraction-recipe');
 const original=JSON.stringify(stored);await syncPlanGroceries(plan,()=>2);assert.equal(JSON.stringify(stored),original);
 console.log('PASS: plan quantity parsing matches shared pantry arithmetic, fractional portions reach exact grocery requirements, display remains practical, recipe references survive, repeated sync is idempotent.');
})().catch(error=>{console.error(error);process.exitCode=1;});
