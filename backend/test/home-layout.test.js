import assert from 'node:assert/strict';
import { homeEditorial, homeMealForHour } from '../../shared/home-layout.js';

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
