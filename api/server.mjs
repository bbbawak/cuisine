import app from '../backend/index.js';

// Production research uses OpenAI web search after Cuisine's own records and the public sources miss.
// Set CUISINE_OPENAI_WEB_SEARCH=0 on the server to turn that step off.
if (process.env.VERCEL_ENV === 'production' && process.env.CUISINE_OPENAI_WEB_SEARCH !== '0') {
  process.env.CUISINE_OPENAI_WEB_SEARCH = '1';
}

export default function handler(req, res) {
  const current = req.url || '';
  if (!current.startsWith('/api/')) {
    const forwarded = req.headers['x-forwarded-uri'] || req.headers['x-invoke-path'] || req.headers['x-vercel-original-url'] || '';
    if (String(forwarded).startsWith('/api/')) req.url = String(forwarded);
  }
  return app(req, res);
}
