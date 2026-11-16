import assert from 'node:assert/strict';
import { shouldImportStore } from '../database.js';

describe('staging isolation', () => {
  it('does not copy local accounts into a new database unless asked', () => {
    assert.equal(shouldImportStore('accounts.json', {}), false);
    assert.equal(shouldImportStore('feed.json', { CUISINE_IMPORT_PERSONAL: '1' }), true);
    assert.equal(shouldImportStore('generated-recipes.json', {}), true);
  });
  it('never copies local accounts into the production database', () => {
    const env = { CUISINE_IMPORT_PERSONAL: '1', DATABASE_URL: 'postgresql://postgres.krmxdqohgonudtllgzfm@aws-1-us-east-1.pooler.supabase.com/postgres' };
    assert.equal(shouldImportStore('accounts.json', env), false);
    assert.equal(shouldImportStore('studio-sessions.json', env), false);
  });
});
