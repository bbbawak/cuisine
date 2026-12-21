import { DIRECT_VIDEO_BYTES, strongVideoVersion } from './private-reel-staging-upload.js';

const managed = /^\/api\/media\/videos\/rendition-([a-f0-9]{32})-[a-f0-9]{32}\.mp4$/;
export const isManagedPrivateRenditionPath = (path) => typeof path === 'string' && managed.test(path);

export async function ownedReadyRendition({ actorId, path, id, ledger, ownsMedia }) {
  if (!actorId || !ledger || !ownsMedia || (!path && !id) || (path && !isManagedPrivateRenditionPath(path))) return null;
  const row = await ledger.readyOwnedRendition({ ownerId:actorId, path, id });
  const matches = managed.exec(row?.path||'');
  if (!row || !matches || matches[1]!==row.id || row.ownerId!==actorId ||
      (path && path!==row.path) || (id && id!==row.id) || !strongVideoVersion(row.version) ||
      !await ownsMedia(row.path,actorId)) return null;
  return row;
}

// Defense for a future publication path. Do not connect this to a public write
// until privacy settings and a transactionally scoped publication check are reviewed.
export async function verifiedRenditionForPublication({ actorId, path, ledger, ownsMedia, storage }) {
  if (!path || !storage) return null;
  const row = await ownedReadyRendition({ actorId, path, ledger, ownsMedia });
  if (!row) return null;
  const key = row.path.slice('/api/media/videos/'.length);
  const actual = await storage.inspect(key,{type:'video/mp4'}).catch(()=>null);
  if (!actual || actual.version!==row.version || actual.type!=='video/mp4' || !Number.isSafeInteger(actual.bytes) ||
      actual.bytes<16 || actual.bytes>DIRECT_VIDEO_BYTES) return null;
  // Recheck ownership and archive state after the provider call.
  const current = await ownedReadyRendition({ actorId, path, id:row.id, ledger, ownsMedia });
  return current?.version===actual.version ? { path:row.path, ownerId:actorId, version:row.version } : null;
}
