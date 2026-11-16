import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase } from '../database.js';
import { applyMigration, rollbackMigration, fingerprint } from '../catalog-migration.js';

const recipe = (id, title, extra = {}) => ({ id, title, privacy: 'public', cuisine: 'Nigeria', servings: 4, minutes: 30, ingredients: [{ name: 'Rice', amount: '200', unit: 'g' }, { name: 'Onion', amount: '1', unit: 'pcs' }], steps: ['Simmer the rice over low heat for 15 minutes until it is tender.'], ...extra });

describe('proposed catalog migration (never run by the server)', function () {
  this.timeout(120000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cuisine-migration-'));
  let db;
  const rows = async () => (await db.query('select id, source, content_hash, published from cuisine_recipes order by id')).rows;
  const ingredients = async () => (await db.query('select id, name from cuisine_ingredients order by id')).rows;
  before(async () => {
    db = await openDatabase({ directory: dir, importDirectory: dir });
    await db.putRecipe(recipe('gen-1', 'Plain Rice'), 'generated');
    await db.putRecipe(recipe('gen-2', 'Rice and Onion'), 'generated');
    await db.putRecipe(recipe('only-live', 'Live Only Rice'), 'generated');
    await db.query("insert into cuisine_ingredients(id,name,aisle,source,license) values('live-ing','Live only ingredient','Pantry','x','x'),('shared-ing','Shared','Pantry','x','x')");
  });
  after(async () => { await db?.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const desired = () => ({
    recipes: [
      { doc: recipe('gen-1', 'Plain Rice'), source: 'generated', origin: 'generated', catalogStatus: 'permanent' },
      { doc: recipe('gen-2', 'Rice and Onion', { description: 'Now with a description.' }), source: 'generated', origin: 'generated', catalogStatus: 'permanent' },
      { doc: recipe('new-cat', 'Catalog Rice'), source: 'catalog', origin: 'catalog', catalogStatus: 'permanent' },
    ],
    tables: { cuisine_ingredients: [{ id: 'shared-ing', name: 'Shared (renamed)', aisle: 'Pantry', source: 'x', license: 'x', external_id: '', note: '' }, { id: 'new-ing', name: 'New', aisle: 'Pantry', source: 'x', license: 'x', external_id: '', note: '' }] },
  });

  it('dry run changes nothing, including the schema', async () => {
    const before = fingerprint(await rows());
    const report = await applyMigration(db, desired(), { migrationId: 'm1', dryRun: true });
    assert.equal(report.recipes.insert.length, 1);
    assert.equal(fingerprint(await rows()), before);
    const columns = (await db.query("select count(*)::int as n from information_schema.columns where table_schema = $1 and table_name = $2 and column_name = 'catalog_status'", ['cuisine_runtime', 'cuisine_recipes'])).rows[0].n;
    assert.equal(columns, 0);
  });

  it('keeps every source label, records provenance, and never deletes', async () => {
    const before = await rows();
    const report = await applyMigration(db, desired(), { migrationId: 'm1' });
    const after = await rows();
    for (const row of before) assert.equal(after.find((item) => item.id === row.id).source, row.source, `${row.id} keeps its label`);
    assert.equal(after.find((item) => item.id === 'new-cat').source, 'catalog');
    assert.ok(after.every((row) => row.published));
    const prov = (await db.query('select id, origin_source, catalog_status, jsonb_array_length(provenance) as events from cuisine_recipes order by id')).rows;
    assert.deepEqual(prov.find((row) => row.id === 'gen-1'), { id: 'gen-1', origin_source: 'generated', catalog_status: 'permanent', events: 1 });
    assert.equal(prov.find((row) => row.id === 'only-live').catalog_status, 'none', 'a recipe the migration does not list is untouched');
    assert.deepEqual(report.wouldRemove.cuisine_ingredients, [['live-ing']]);
    assert.ok((await ingredients()).some((row) => row.id === 'live-ing'), 'a row only in the database is kept');
    assert.equal((await ingredients()).find((row) => row.id === 'shared-ing').name, 'Shared (renamed)');
    await assert.rejects(() => applyMigration(db, desired(), { migrationId: 'm1' }), /already ran/);
  });

  it('rolls back only what it changed and keeps later writes', async () => {
    await db.putRecipe(recipe('later', 'Posted afterwards'), 'community');
    const result = await rollbackMigration(db, 'm1');
    assert.ok(result.restored >= 2 && result.deleted >= 2);
    const after = await rows();
    assert.ok(after.some((row) => row.id === 'later'), 'the later recipe survives');
    assert.ok(!after.some((row) => row.id === 'new-cat'), 'the inserted recipe is removed');
    assert.equal((await ingredients()).find((row) => row.id === 'shared-ing').name, 'Shared');
    assert.ok(!(await ingredients()).some((row) => row.id === 'new-ing'));
    assert.equal((await db.query('select count(*)::int as n from cuisine_recipes where catalog_status <> $1', ['none'])).rows[0].n, 0);
  });

  it('deletes only rows named in a separate approval, and the rollback restores them', async () => {
    const before = fingerprint(await ingredients());
    const report = await applyMigration(db, desired(), { migrationId: 'm2', allowDestructive: { cuisine_ingredients: [['live-ing']] } });
    assert.deepEqual(report.removed.cuisine_ingredients, [['live-ing']]);
    assert.ok(!(await ingredients()).some((row) => row.id === 'live-ing'));
    await rollbackMigration(db, 'm2');
    assert.equal(fingerprint(await ingredients()), before);
  });
});
