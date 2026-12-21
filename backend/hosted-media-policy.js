// A Vercel function's writable disk is not durable or shared with other instances.
// Recipe photos use a separate backing store; never repurpose that public bucket
// for Community clips, which can be private or followers-only.
const mediaWrites = new Set([
  '/api/media/videos', '/api/media/photo-clips', '/api/media/audio',
  '/api/media/narration', '/api/media/jobs', '/api/media/compositions',
]);

export const hostedMediaUnavailable =
  'Video uploads and rendering are temporarily unavailable on this host. Keep your original clips and try again later.';

export function blockEphemeralMediaWrite({ serverless, method, path, body }) {
  if (!serverless || method !== 'POST') return false;
  const target = String(path || '').toLowerCase().replace(/\/+$/, '');
  return mediaWrites.has(target) || (target === '/api/feed' && Boolean(body?.video?.url));
}
