// Loaded only by the browser-test server (`node --import`). It swaps the production reel setup, which needs
// Supabase, for a local one. The app's own code has no test switch.
import { registerHooks } from 'node:module';

if (process.env.NODE_ENV !== 'e2e' || process.env.VERCEL || process.env.DATABASE_URL) throw new Error('The local reel service is for browser tests only.');
const local = new URL('./reel-service.mjs', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === './durable-reel-runtime.js' && context.parentURL?.endsWith('/backend/index.js')) return { url: local, shortCircuit: true };
    return next(specifier, context);
  },
});
