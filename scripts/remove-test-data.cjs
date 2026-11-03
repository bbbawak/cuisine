// Removes accounts, profiles, and posts that manual test runs created in the dev data files.
// Test usernames start with "atelier", "e2e", or "dbg". Stop the backend first: it keeps these
// files in memory and would write the entries back.
// Run: node scripts/remove-test-data.cjs            (shows what would be removed)
//      node scripts/remove-test-data.cjs --apply    (removes them, keeping a .bak copy of each file)
const fs = require('fs');
const path = require('path');

const backend = path.join(__dirname, '..', 'backend');
const TEST = /^(atelier|e2e|dbg)[a-z0-9]*$/i;
const apply = process.argv.includes('--apply');

function edit(name, change) {
  const file = path.join(backend, name);
  if (!fs.existsSync(file)) return;
  const before = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { after, removed } = change(before);
  console.log(`${name}: ${removed} test entr${removed === 1 ? 'y' : 'ies'}`);
  if (apply && removed) {
    fs.copyFileSync(file, `${file}.bak`);
    fs.writeFileSync(file, JSON.stringify(after, null, 2));
  }
}

const testIds = new Set();

edit('accounts.json', (data) => {
  const list = Array.isArray(data) ? data : data.accounts || [];
  const keep = list.filter((item) => {
    const test = TEST.test(item.username || '');
    if (test) testIds.add(item.id);
    return !test;
  });
  return { after: Array.isArray(data) ? keep : { ...data, accounts: keep }, removed: list.length - keep.length };
});

edit('studio-sessions.json', (data) => {
  const profiles = data.profiles || [];
  const keep = profiles.filter((item) => !TEST.test(item.username || '') && !testIds.has(item.id));
  return { after: { ...data, profiles: keep }, removed: profiles.length - keep.length };
});

edit('feed.json', (posts) => {
  const keep = posts.filter((post) => !TEST.test(post.username || '') && !testIds.has(post.authorId));
  return { after: keep, removed: posts.length - keep.length };
});

if (!apply) console.log('Nothing changed. Add --apply to remove these.');
