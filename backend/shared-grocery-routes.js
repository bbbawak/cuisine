import { createHash, randomBytes } from 'node:crypto';

const hash = value => createHash('sha256').update(value).digest('hex');
const prefix = 'shared-grocery:';
const idPattern = /^[a-f0-9]{64}$/;
const codePattern = /^[a-f0-9]{48}$/;
function rows(value) { return value?.rows || []; }
function cleanItems(items) {
  if (!Array.isArray(items) || items.length > 200) return null;
  const seen = new Set();
  const result = [];
  for (const row of items) {
    if (!row || typeof row.id !== 'string' || !row.id || row.id.length > 200 ||
        seen.has(row.id) || typeof row.name !== 'string' || !row.name.trim() || row.name.length > 160 ||
        typeof row.amount !== 'string' || row.amount.length > 100 || typeof row.done !== 'boolean') return null;
    seen.add(row.id);
    result.push({ id: row.id, name: row.name.trim(), amount: row.amount.trim(), done: row.done,
      ...(typeof row.price === 'number' && Number.isFinite(row.price) && row.price >= 0 && row.price <= 100000 ? { price: row.price } : {}) });
  }
  return result;
}
function present(doc, who) {
  return { id: doc.id, title: doc.title, items: doc.items, revision: doc.revision,
    updatedAt: doc.updatedAt, owner: doc.owner === who, memberCount: doc.members.length,
    accepting: doc.accepting };
}

// Documents are stored server-side, never in a public bucket. Membership is checked in
// each SQL statement, and compare-and-swap prevents stale clients overwriting edits.
export function sharedGroceryHandlers(getDatabase, { token = () => randomBytes(24).toString('hex'), now = () => new Date().toISOString() } = {}) {
  const handle = fn => async (req, res) => {
    res.set?.('Cache-Control', 'no-store');
    if (!req.actor?.id) return res.status(401).json({ error: 'Sign in to collaborate on grocery lists.' });
    try {
      const db = getDatabase();
      if (!db) return res.status(503).json({ error: 'Shared grocery lists are unavailable.' });
      return await fn(req, res, db, hash(String(req.actor.id)));
    } catch {
      return res.status(503).json({ error: 'Could not reach shared grocery lists. Try again.' });
    }
  };
  const get = async (db, id, who) => rows(await db.query(
    "select payload from cuisine_documents where key=$1 and payload->'members' ? $2", [prefix + id, who]))[0]?.payload;
  return {
    read: handle(async (_req, res, db, who) => {
      const records = rows(await db.query(
        "select payload from cuisine_documents where key like 'shared-grocery:%' and payload->'members' ? $1 order by payload->>'updatedAt' desc limit 100", [who]));
      return res.json({ lists: records.map(row => present(row.payload, who)) });
    }),
    create: handle(async (req, res, db, who) => {
      const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
      const items = cleanItems(req.body?.items);
      if (!title || title.length > 200 || !items) return res.status(400).json({ error: 'Enter a valid list title and items.' });
      if (!await db.consumeLimit('shared-grocery:create:' + who, 15, 3600)) return res.status(429).json({ error: 'Try again later.' });
      const code = token(), id = hash(code);
      const doc = { id, title, items, owner: who, members: [who], revision: 1, accepting: true, updatedAt: now() };
      await db.query('insert into cuisine_documents(key,payload) values($1,$2::jsonb)', [prefix + id, JSON.stringify(doc)]);
      return res.status(201).json({ list: present(doc, who), inviteCode: code });
    }),
    join: handle(async (req, res, db, who) => {
      const code = typeof req.body?.code === 'string' ? req.body.code.trim().toLowerCase() : '';
      if (!codePattern.test(code)) return res.status(400).json({ error: 'Enter a valid invitation code.' });
      if (!await db.consumeLimit('shared-grocery:join:' + who, 20, 3600)) return res.status(429).json({ error: 'Try again later.' });
      const id = hash(code);
      const existing = await get(db, id, who);
      if (existing) return res.json({ list: present(existing, who) });
      const updated = rows(await db.query(
        "update cuisine_documents set payload=jsonb_set(payload,'{members}',(payload->'members') || to_jsonb($2::text)) where key=$1 and payload->>'accepting'='true' and not (payload->'members' ? $2) and jsonb_array_length(payload->'members')<20 returning payload", [prefix + id, who]))[0]?.payload;
      const doc = updated || await get(db, id, who);
      return doc ? res.json({ list: present(doc, who) }) : res.status(404).json({ error: 'This invitation is invalid, closed, or full.' });
    }),
    save: handle(async (req, res, db, who) => {
      const id = req.params.id, revision = req.body?.revision, items = cleanItems(req.body?.items);
      if (!idPattern.test(id) || !Number.isSafeInteger(revision) || revision < 1 || !items)
        return res.status(400).json({ error: 'Invalid list update.' });
      const changed = rows(await db.query(
        "update cuisine_documents set payload=payload || $4::jsonb where key=$1 and payload->'members' ? $2 and (payload->>'revision')::integer=$3 returning payload",
        [prefix + id, who, revision, JSON.stringify({ items, revision: revision + 1, updatedAt: now() })]))[0]?.payload;
      if (changed) return res.json({ list: present(changed, who) });
      const existing = await get(db, id, who);
      if (!existing) return res.status(404).json({ error: 'List not available.' });
      return res.status(409).json({ error: 'Another shopper updated this list. Refresh and retry your change.', list: present(existing, who) });
    }),
    close: handle(async (req, res, db, who) => {
      if (!idPattern.test(req.params.id)) return res.status(400).json({ error: 'Invalid list.' });
      const doc = rows(await db.query(
        "update cuisine_documents set payload=jsonb_set(payload,'{accepting}','false'::jsonb) where key=$1 and payload->>'owner'=$2 returning payload",
        [prefix + req.params.id, who]))[0]?.payload;
      return doc ? res.json({ list: present(doc, who) }) : res.status(404).json({ error: 'List not available.' });
    }),
  };
}
