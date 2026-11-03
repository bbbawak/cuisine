import app from '../backend/index.js';

export default function handler(req, res) {
  const current = req.url || '';
  if (!current.startsWith('/api/')) {
    const forwarded = req.headers['x-forwarded-uri'] || req.headers['x-invoke-path'] || req.headers['x-vercel-original-url'] || '';
    if (String(forwarded).startsWith('/api/')) req.url = String(forwarded);
  }
  return app(req, res);
}
