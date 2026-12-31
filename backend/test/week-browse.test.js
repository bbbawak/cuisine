import { describe,it } from 'node:test';
import assert from 'node:assert/strict';
import { previewPlanWeek,archiveOnWeekActivation } from '../../shared/week-browse.js';
describe('Plan Week read-only calendar preview',()=>{
  const active={start:'2026-12-28',days:[{id:'one'}],cooked:['1:dinner']};
  const saved={start:'2027-01-04',days:[{id:'two'}]};
  it('returns saved or empty future calendar previews without altering the active plan',()=>{
    const history=[saved];
    const before=JSON.stringify({active,history});
    assert.deepEqual(previewPlanWeek('2027-01-04',active,history),saved);
    assert.deepEqual(previewPlanWeek('2027-01-11',active,history),{start:'2027-01-11',days:[],cooked:[]});
    assert.equal(JSON.stringify({active,history}),before);
  });
  it('archives the active week only after explicit activation',()=>{
    const history=[saved];
    const archive=archiveOnWeekActivation(active,saved.start,history,'2026-12-30T00:00:00Z');
    assert.equal(archive.length,1);
    assert.deepEqual(archive[0],{...active,savedAt:'2026-12-30T00:00:00Z'});
    assert.deepEqual(history,[saved]);
  });
});
