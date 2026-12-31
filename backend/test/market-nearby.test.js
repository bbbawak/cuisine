import { describe,it } from 'node:test';
import assert from 'node:assert/strict';
import { mergeNearbyRetailers } from '../../shared/market-nearby.js';
describe('Market nearby retailer display',()=>{
  it('merges branches returned by both endpoints but retains distinct branches',()=>{
    const a='Kroger - Ponce · 725 Ponce de Leon Ave NE · Atlanta';
    const b='Kroger - Ansley Mall · 1700 Monroe Dr NE · Atlanta';
    assert.deepEqual(mergeNearbyRetailers([{key:'1',name:a},{key:'2',name:b}], [{id:'a',label:a},{id:'b',label:b}]).map(row=>row.label),[a,b]);
  });
  it('handles missing and normalized duplicate labels without merging different addresses',()=>{
    assert.deepEqual(mergeNearbyRetailers([{name:'  Kroger · 12 Main  St '},{name:'Kroger · 23 Main St'},{}],[{label:'kroger · 12 main st'},{name:'Publix · 40 Main St'}]).map(row=>row.label),['Kroger · 12 Main St','Kroger · 23 Main St','Publix · 40 Main St']);
  });
});
