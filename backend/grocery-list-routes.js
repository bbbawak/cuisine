import { createHash } from 'node:crypto';

const idPattern = /^[\w:-]{1,160}$/;
const boundedText = (value, max) => typeof value === 'string' && value.length <= max;

function validList(list) {
  return list && typeof list.id === 'string' && idPattern.test(list.id) && boundedText(list.title, 200) && list.title.trim() &&
    typeof list.savedAt === 'string' && Number.isFinite(Date.parse(list.savedAt)) &&
    Array.isArray(list.items) && list.items.length <= 200 &&
    list.items.every(item => item && boundedText(item.id, 200) && item.id &&
      boundedText(item.name, 160) && item.name.trim() && boundedText(item.amount, 100) && typeof item.done === 'boolean');
}

export function groceryListHandlers(getDatabase) {
  const storage = async (req, res, work) => {
    if (!req.actor?.id) return res.status(401).json({ error: 'This grocery list requires a signed-in account.' });
    try {
      const database = getDatabase();
      if (!database) return res.status(503).json({ error: 'Account grocery lists are unavailable right now.' });
      const owner = createHash('sha256').update(String(req.actor.id)).digest('hex');
      return await work(database, `grocery-list:${owner}:`);
    } catch {
      return res.status(503).json({ error: 'Cuisine couldn’t reach your saved grocery lists. Try again.' });
    }
  };
  return {
    read: (req, res) => storage(req, res, async (db, prefix) => {
      const lists = (await db.documentsLike(prefix)).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
      return res.json({ lists });
    }),
    save: (req, res) => storage(req, res, async (db, prefix) => {
      const list = req.body?.list;
      if (!validList(list) || list.id !== req.params.id) {
        return res.status(400).json({ error: 'The grocery list could not be saved because its contents are invalid.' });
      }
      await db.saveDocument(prefix + list.id, list);
      return res.json({ saved: true, id: list.id });
    }),
  };
}
