import assert from 'node:assert/strict';
import { localVariant } from '../../shared/card-photo.js';
import { homeEditorial, homeMealForHour, homeMealPhotoSlot } from '../../shared/home-layout.js';

describe('Home’s cooking and browse sections', () => {
  it('picks the meal for the device’s local hour', () => {
    assert.deepEqual([8, 11, 13, 14, 20].map(homeMealForHour), ['breakfast', 'lunch', 'lunch', 'dinner', 'dinner']);
  });

  it('features one timely menu and otherwise rotates editorial collections', () => {
    const items = [{ id: 'example' }];
    const country = { id: 'country', title: 'Lunch in Thailand', href: '/explore?country=TH', items };
    const island = { id: 'caribbean', title: 'Taste the Caribbean', items };
    const tonight = { id: 'tonight', title: 'Lunch, made easy', items };
    const season = { id: 'season', title: 'The Thanksgiving table', items };
    assert.equal(homeEditorial({ season, shelves: [tonight, country, island] }, 0), season);
    assert.deepEqual(homeEditorial({ shelves: [tonight, country, island] }, 0), { ...country, title: 'A taste of Thailand' });
    assert.equal(homeEditorial({ shelves: [tonight, country, island] }, 1), island);
    assert.equal(homeEditorial({ shelves: [tonight] }, 0), null);
  });
});

 describe('Responsive home photo transfer sizing', () => {
  it('uses 320px images for 390px two-column cards and compact rows, and 640px for wider cards', () => {
    const photo = '/photos/dish.png';
    for (const width of [320, 360, 390]) assert.match(localVariant(photo, homeMealPhotoSlot(width)), /-w320\.webp$/);
    for (const width of [768, 1024, 1280]) assert.match(localVariant(photo, homeMealPhotoSlot(width)), /-w640\.webp$/);
    assert.match(localVariant(photo, homeMealPhotoSlot(390, true)), /-w320\.webp$/);
  });
});
