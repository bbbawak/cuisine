import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CHLOE_DESTINATIONS, chloeNavigationIntent } from '../../shared/chloe-navigation.js';
describe('CHLOE destination navigation', () => {
  it('accepts explicit culinary destinations and spoken politeness', () => {
    const commands = [
      ['CHLOE, take me home!', '/home'],
      ['Open Market.', '/home/market'],
      ['Show Dining', '/home/dining'],
      ['open my kitchen', '/kitchen'],
      ['show my cookbook', '/cookbook'],
      ['take me to Studio', '/studio/create'],
      ['please open my settings', '/profile/settings'],
      ['go to the world food atlas', '/home/atlas'],
      ['open my meal plan please', '/home/meal-plan'],
      ['open camera', '/camera'],
      ['open live rooms', '/challenges/feed?lane=live'],
    ];
    for (const [command, expected] of commands) assert.equal(chloeNavigationIntent(command), expected, command);
  });
  it('has a fixed internal path for every canonical destination', () => {
    assert.equal(Object.keys(CHLOE_DESTINATIONS).length, 36);
    for (const path of Object.values(CHLOE_DESTINATIONS)) assert.match(path, /^\/[a-z0-9/-]+(?:\?lane=live)?$/);
  });
  it('does not reinterpret food or data queries as navigation', () => {
    for (const command of ['show my pantry','show my grocery list','show my saved recipes','show my week','show me chicken recipes','open my cookbook and buy chicken','show my notifications','go to the market tomorrow','go back','next step','order it','open https://evil.example']) {
      assert.equal(chloeNavigationIntent(command), null, command);
    }
  });
});
