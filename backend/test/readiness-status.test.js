import assert from 'node:assert/strict';
import {readinessOf} from '../../shared/readiness-status.js';
describe('readiness labels',()=>{
 it('distinguishes confirmed readiness from unknown amounts',()=>{
 assert.equal(readinessOf({ready:true,missing:[],unknown:[]}).label,'Ready with your pantry');
 assert.equal(readinessOf({ready:false,missing:[],unknown:[{name:'Eggs'}]}).state,'check');
 });
 it('does not count uncertain amounts as missing food',()=>{
 const status=readinessOf({ready:false,missing:[{name:'Tomato'}],unknown:[{name:'Eggs'}]});
 assert.equal(status.label,'Missing 1 ingredient · check amounts');
 assert.equal(status.detail,'Tomato, Eggs');
 });
});
