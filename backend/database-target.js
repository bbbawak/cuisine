const STAGING = 'ebvxalfksspuclrfstmh';
const PRODUCTION = 'krmxdqohgonudtllgzfm';

export function databaseTarget(connection) {
  if (!connection) return 'local';
  try {
    const url = new URL(connection);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) return 'other';
    const host = url.hostname;
    const user = decodeURIComponent(url.username);
    const isPooler = /^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(host);
    const matches = (project) => host === `db.${project}.supabase.co`
      || (isPooler && user.endsWith(`.${project}`));
    if (matches(STAGING)) return 'staging';
    if (matches(PRODUCTION)) return 'production';
  } catch { /* An invalid or unsupported URL is not staging. */ }
  return 'other';
}

export function isStagingDatabase(env = process.env) {
  return env.CUISINE_STAGING === '1' && databaseTarget(env.DATABASE_URL) === 'staging';
}
