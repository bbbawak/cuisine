import assert from 'assert';
import { createGroups } from '../groups.js';

const ada = { id: 'ada', name: 'Ada', username: 'adacooks' };
const koa = { id: 'koa', name: 'Koa', username: 'koacooks' };

describe('cooking groups', () => {
  it('lets anyone join a public group and keeps a private group closed until the owner accepts', () => {
    const groups = createGroups();
    const open = groups.create(ada, { name: 'Sunday beans', about: 'Beans and plantain.', isPrivate: false });
    const closed = groups.create(ada, { name: 'Family pot', about: 'Home meals.', isPrivate: true });
    const joined = groups.join(open.id, koa);
    assert.equal(joined.status, 'accepted');
    const asked = groups.join(closed.id, koa);
    assert.equal(asked.status, 'pending');
    assert.throws(() => groups.members(closed.id, koa.id, 'ada'), /Join this group/);
    const accepted = groups.review(closed.id, ada.id, koa.id, true);
    assert.equal(accepted.requests.length, 0);
    const found = groups.members(closed.id, koa.id, 'ada');
    assert.equal(found.length, 1);
    assert.equal(found[0].username, 'adacooks');
    assert.equal(groups.members(closed.id, ada.id, 'nobody').length, 0);
  });

  it('refuses a group name that is a link', () => {
    const groups = createGroups();
    assert.throws(() => groups.create(ada, { name: 'See https://example.com', isPrivate: false }), /cooking/);
  });
});
