import assert from 'node:assert/strict';
import { beginResolution, clearResolutions, publicResolution, readResolution, runResolution } from '../resolution-jobs.js';

const recipe = { id: 'githeri-1', title: 'Githeri', persisted: true };

describe('recipe resolution jobs', () => {
  beforeEach(() => clearResolutions());

  it('runs one job when the same dish is requested twice at once', async () => {
    let calls = 0;
    const work = async (job) => {
      calls += 1;
      job.status = 'validating';
      await new Promise((resolve) => setTimeout(resolve, 30));
      return { status: 'ready', recipe };
    };
    const [first, second] = await Promise.all([runResolution('v1|githeri', work), runResolution('v1|githeri', work)]);
    assert.equal(calls, 1);
    assert.equal(first.recipe.id, 'githeri-1');
    assert.equal(second.recipe.id, 'githeri-1');
    assert.equal(publicResolution(readResolution('v1|githeri')).status, 'ready');
  });

  it('reuses a saved resolution and retries a failure', async () => {
    let calls = 0;
    await runResolution('v1|mofongo', async () => ({ status: 'ready', recipe: { id: 'mofongo-1', title: 'Mofongo' } }));
    await runResolution('v1|mofongo', async () => { calls += 1; return { status: 'ready', recipe: { id: 'other', title: 'Other' } }; });
    assert.equal(calls, 0);
    assert.equal(readResolution('v1|mofongo').recipe.id, 'mofongo-1');
    let tries = 0;
    const failed = await runResolution('v1|shawarma', async () => { tries += 1; return { status: 'failed', error: 'The recipe service is not configured. This dish was not marked as missing.', retry: false, category: 'provider' }; });
    assert.equal(failed.status, 'failed');
    assert.equal(failed.category, 'provider');
    const again = await runResolution('v1|shawarma', async () => { tries += 1; return { status: 'ready', recipe: { id: 'shawarma-1', title: 'Shawarma' } }; });
    assert.equal(tries, 2);
    assert.equal(again.status, 'ready');
  });

  it('returns the job before generation finishes and keeps a second request on that job', async () => {
    let calls = 0;
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const first = beginResolution('v1|khachapuri', async () => {
      calls += 1;
      await gate;
      return { status: 'ready', recipe };
    });
    const second = beginResolution('v1|khachapuri', async () => {
      calls += 1;
      return { status: 'ready', recipe: { id: 'other', title: 'Other' } };
    });
    assert.equal(second, first);
    assert.equal(publicResolution(first).status, 'resolving');
    assert.equal(publicResolution(first).stage, 'queued');
    assert.equal(calls, 0);
    release();
    await first.promise;
    assert.equal(calls, 1);
    assert.equal(readResolution('v1|khachapuri').recipe.id, 'githeri-1');
    assert.equal(publicResolution(readResolution('v1|khachapuri')).stage, 'completed');
  });

  it('keeps a recipe readable when the photograph is still missing', async () => {
    const job = await runResolution('v1|pozole', async () => ({ status: 'ready', recipe: { id: 'pozole-1', title: 'Pozole', image: '', imageStatus: 'pending' } }));
    assert.equal(job.status, 'ready');
    assert.equal(job.recipe.image, '');
    assert.equal(job.recipe.imageStatus, 'pending');
  });
});
