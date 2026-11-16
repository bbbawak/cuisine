import { describe, it } from 'mocha';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { recipes } from '../data.js';
import { goatRecipes } from '../goat-recipes.js';
import { fileSubject, identityVerdict, provenanceProblems, sharedPictures, applyReview, tokens } from '../../shared/image-identity.js';
import { unpicturedRecipes } from '../../shared/dish-photo-fit.js';

const web = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'web');

const review = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'image-review.json'), 'utf8'));
const vision = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'benchmark', 'results', 'image-vision.json'), 'utf8'));

describe('picture identity release gate', () => {
  it('names the dish from a file address and ignores opaque names', () => {
    assert.deepEqual(fileSubject('/photos/dish-apple-pie.png').tokens, ['apple', 'pie']);
    assert.deepEqual(fileSubject('https://x/y/2014_Bruschetta_The_Larder.jpg?utm=1').tokens.slice(0, 1), ['bruschetta']);
    assert.equal(fileSubject('/photos/3fa9c2d41e7b.jpg').opaque, true);
    assert.equal(fileSubject('/photos/IMG_2231.jpg').opaque, true);
    assert.deepEqual(tokens('Peppered Goat Meat'), ['pepper', 'goat']);
  });

  it('flags a rice file on a goat dish, and a file that names nothing', () => {
    const goat = { id: 'peppered-goat-meat', title: 'Peppered Goat Meat', aliases: ['Asun'] };
    const rice = { id: 'jollof', title: 'Jollof Rice', aliases: [] };
    const swapped = { ...goat, image: '/photos/jollof.jpg' };
    const verdict = identityVerdict(swapped, [swapped, rice]);
    assert.equal(verdict.status, 'mismatch');
    assert.equal(verdict.rival, 'jollof');
    assert.equal(identityVerdict({ ...goat, image: '/photos/asun.jpg' }, [goat, rice]).status, 'match');
    assert.equal(identityVerdict({ ...goat, image: '/photos/a1b2c3d4e5f6.jpg' }, [goat, rice]).status, 'unverified');
    assert.equal(identityVerdict({ ...goat, image: '' }, [goat, rice]).status, 'none');
  });

  it('lets a person settle an unverified picture, and a rejection always wins', () => {
    assert.equal(applyReview({ status: 'unverified', reason: '' }, { status: 'approved', by: 'editor' }).status, 'match');
    assert.equal(applyReview({ status: 'match', reason: '' }, { status: 'rejected', note: 'shows rice' }).status, 'mismatch');
    assert.equal(applyReview({ status: 'mismatch', reason: '' }, { status: 'approved' }).status, 'mismatch');
  });

  it('has no mismatched picture and no file shared by two dishes in the shipped catalog', () => {
    const live = recipes.filter((recipe) => !unpicturedRecipes.has(recipe.id));
    const bad = live.map((recipe) => ({ id: recipe.id, verdict: identityVerdict(recipe, live) })).filter((item) => item.verdict.status === 'mismatch');
    assert.deepEqual(bad.map((item) => `${item.id}: ${item.verdict.reason}`), []);
    assert.deepEqual(sharedPictures(live), []);
  });

  it('has no byte-identical picture under two different dishes', () => {
    const byHash = new Map();
    for (const recipe of recipes.filter((item) => item.image && !/^https?:/.test(item.image) && !unpicturedRecipes.has(item.id))) {
      const file = path.join(web, recipe.image.replace(/^\//, ''));
      assert.ok(fs.existsSync(file), `${recipe.id} points at a missing file ${recipe.image}`);
      const hash = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      byHash.set(hash, [...(byHash.get(hash) || []), recipe.id]);
    }
    assert.deepEqual([...byHash.values()].filter((ids) => ids.length > 1), []);
  });

  it('records where every shown picture came from; pictures with only a generic credit are withheld', () => {
    const unrecorded = recipes.filter((recipe) => !unpicturedRecipes.has(recipe.id) && provenanceProblems(recipe).length).map((recipe) => recipe.id).sort();
    assert.deepEqual(unrecorded, []);
    // Credited only as "Wikimedia Commons, CC BY-SA" (no photographer, file or page). Withheld until the source is found or the picture replaced.
    for (const id of ['cornchaff', 'eru', 'katikati']) {
      assert.ok(provenanceProblems(recipes.find((recipe) => recipe.id === id)).length > 0, `${id} has no usable credit`);
      assert.ok(unpicturedRecipes.has(id), `${id} is withheld`);
    }
    // Koki names its photographer, licence and Commons file, so it stays.
    assert.deepEqual(provenanceProblems(recipes.find((recipe) => recipe.id === 'koki')), []);
    assert.equal(unpicturedRecipes.has('koki'), false);
  });

  it('gives the new goat dishes no picture at all rather than another dish\'s', () => {
    for (const recipe of goatRecipes) assert.equal(recipe.image, '', recipe.id);
  });

  it('withholds a picture known to show a different dish', () => {
    for (const id of ['egusi-cm', 'egusi', 'curry', 'waakye', 'maccheese', 'nasigoreng', 'congee', 'beansplantain', 'masalaomelette']) assert.ok(unpicturedRecipes.has(id), id);
  });

  it('keeps the picture review record honest', () => {
    const ids = new Set(recipes.map((recipe) => recipe.id));
    for (const [id, entry] of Object.entries(review)) {
      assert.ok(ids.has(id), `${id} is a real recipe`);
      assert.ok(['approved', 'noted', 'rejected'].includes(entry.status), `${id} has a known status`);
      assert.ok(entry.by && entry.note, `${id} says who looked and what they saw`);
      if (entry.status === 'rejected') assert.ok(unpicturedRecipes.has(id), `${id} was rejected, so its picture stays withheld`);
    }
  });

  it('has no picture the vision check doubted that nobody has looked at', () => {
    assert.ok(vision.calls > 250, 'the vision pass covered the catalog');
    const unsettled = vision.results.filter((item) => (item.shows === 'differs' || item.shows === 'not-food') && !review[item.id]);
    assert.deepEqual(unsettled.map((item) => `${item.id}: saw ${item.saw}`), []);
  });
});
