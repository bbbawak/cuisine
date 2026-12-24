import { isStagingDatabase, databaseTarget } from './database-target.js';
import { privateMediaSettings } from './private-reel-staging-storage.js';
const ownerPattern = /^[A-Za-z0-9:_-]{3,120}$/;
export function privateVideoStagingConfig(env = process.env) {
  if (env.CUISINE_STAGING_VIDEO_ENABLED !== '1' || !isStagingDatabase(env) || !privateMediaSettings(env)) return null;
  const owners = String(env.CUISINE_STAGING_VIDEO_ACCOUNTS || '').split(',').map(x=>x.trim());
  if (!owners.length || owners.length > 12 || owners.some(x=>!ownerPattern.test(x)) || new Set(owners).size !== owners.length) return null;
  return { owners };
}

