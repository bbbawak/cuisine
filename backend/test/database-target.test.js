import assert from 'node:assert/strict';
import { databaseTarget, isStagingDatabase } from '../database-target.js';

const staging = 'ebvxalfksspuclrfstmh';
const production = 'krmxdqohgonudtllgzfm';
const direct = (ref) => `postgresql://postgres@db.${ref}.supabase.co:5432/postgres`;
const pooled = (ref) => `postgres://postgres.${ref}@aws-0-us-east-1.pooler.supabase.com:6543/postgres`;

describe('hosted Chloe database targets', () => {
  it('distinguishes exact staging and production direct and pooled endpoints', () => {
    for (const address of [direct(staging), pooled(staging)]) assert.equal(databaseTarget(address), 'staging');
    for (const address of [direct(production), pooled(production)]) assert.equal(databaseTarget(address), 'production');
  });
  it('allows staging mode only when enabled and bound to the known staging project', () => {
    assert.equal(isStagingDatabase({ CUISINE_STAGING: '1', DATABASE_URL: pooled(staging) }), true);
    for (const DATABASE_URL of [undefined, 'not-a-url', 'postgres://localhost/postgres', direct(production)]) {
      assert.equal(isStagingDatabase({ CUISINE_STAGING: '1', DATABASE_URL }), false);
    }
    assert.equal(isStagingDatabase({ DATABASE_URL: direct(staging) }), false);
  });
});
