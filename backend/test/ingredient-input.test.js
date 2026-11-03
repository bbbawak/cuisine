import assert from 'node:assert/strict';
import { ingredientInput } from '../../shared/ingredient-input.js';
describe('ingredient search input',()=>{
 it('accepts comma, semicolon and newline separated names without invented quantities',()=>{
 const rows=ingredientInput('eggs, rice; tomatoes\neggs');assert.equal(rows.length,3);assert(rows.every(row=>row.amount===''&&row.unit===''));assert.equal(new Set(rows.map(r=>r.id)).size,3);
 });
 it('replaces only the entered ingredient and keeps unrelated recorded quantities',()=>{
 const before=[{id:'a',name:'Eggs',amount:'4',unit:'piece'},{id:'b',name:'Rice',amount:'2',unit:'cup'}];const next=ingredientInput('eggs',before,{amount:'6',unit:'piece'});assert.equal(before[0].amount,'4');assert.equal(next.find(r=>r.name==='Rice').amount,'2');assert.equal(next.find(r=>r.name==='eggs').amount,'6');assert.equal(next.length,2);
 });
 it('never applies one quantity to several ingredients',()=>{assert.throws(()=>ingredientInput('eggs, rice',[],{amount:'4',unit:'piece'}),/one ingredient/);});
 it('rejects overflow without silently dropping earlier ingredients',()=>{const before=Array.from({length:100},(_,i)=>({id:String(i),name:`food ${i}`}));assert.throws(()=>ingredientInput('onion',before),/100/);assert.equal(before.length,100);});
});
