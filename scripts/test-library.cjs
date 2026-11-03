const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path'); const ts = require('typescript');
const local = new Map(); const you = {id:'owner', name:'Cook'};
let modern = false;
let remote = {id:'recipe',ownerId:you.id,ownerName:you.name,title:'Soup',cuisine:'Household cooking',privacy:'public',ingredients:[{name:'Carrot',amount:'1',unit:''}],steps:['Simmer the carrot until it is tender.'],minutes:15,servings:2,image:''};
const requestJson = async (_url, init) => {
  if (init?.method === 'POST') { const input = JSON.parse(init.body); if (modern) remote = {...remote,...input,cuisines:input.cuisines || []}; else remote = {...remote,cuisine:String(input.cuisine || '').slice(0,40)}; return {recipe:{...remote}}; }
  return {recipes:[{...remote}]};
};
const source = fs.readFileSync(path.join(__dirname,'../src/lib/library.ts'),'utf8');
const compiled = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,esModuleInterop:true}}).outputText;
const loaded = {exports:{}};
const requireMock = (name) => name === '@/lib/http' ? {requestJson} : name === '@/utils/api' ? {getApiUrl:()=> 'http://isolated.test'} : name === '@react-native-async-storage/async-storage' ? {getItem:async(key)=>local.get(key)||null,setItem:async(key,value)=>local.set(key,value)} : (()=>{throw new Error(`Unexpected dependency: ${name}`)})();
new Function('require','module','exports',compiled)(requireMock,loaded,loaded.exports);
(async()=>{
  const {libraryApi} = loaded.exports;
  const input = {...remote,cuisines:['Unlisted regional tradition'],countries:['Japan'],originNote:'A source-backed cultural note.',originSources:['https://example.org/history']};
  const longCuisine = 'A very detailed household and regional cooking tradition';
  const olderSave = await libraryApi.save(you, {...input,cuisine:longCuisine});
  assert.equal(olderSave.cuisinePending,true);
  assert.equal((await libraryApi.list(you)).recipes[0].cuisine,longCuisine);
  const saved = await libraryApi.save(you,input);
  assert.equal(saved.metadataPending,true); assert.deepEqual(saved.cuisines,input.cuisines);
  assert.equal((await libraryApi.list(you)).recipes[0].originNote,input.originNote);
  modern = true; remote = {...remote,cuisines:[]};
  assert.deepEqual((await libraryApi.list(you)).recipes[0].cuisines,input.cuisines,'upgrade cannot erase pending local details');
  const reconciled = await libraryApi.save(you,input);
  assert.equal(reconciled.metadataPending,false); assert.deepEqual(remote.cuisines,input.cuisines);
  assert.equal((await libraryApi.list(you)).recipes[0].metadataPending,undefined);
  console.log('PASS: old API preserves pending recipe metadata; reload and upgrade retain it; explicit save reconciles with the updated API.');
})().catch((error)=>{console.error(error);process.exitCode=1;});
