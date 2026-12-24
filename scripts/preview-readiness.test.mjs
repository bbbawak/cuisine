import assert from 'node:assert/strict';
import test from 'node:test';
import {checkPreview} from './preview-readiness.mjs';
const ref='ebvxalfksspuclrfstmh';
const env={VERCEL_ENV:'preview', EXPO_PUBLIC_SUPABASE_URL:'https://'+ref+'.supabase.co', EXPO_PUBLIC_SUPABASE_ANON_KEY:'sb_publishable_fixture', DATABASE_URL:'postgresql://postgres.'+ref+':fixture@aws-0-us-east-1.pooler.supabase.com/postgres'};
test('accepts staging project only without MealMe enabled',()=>assert.ok(Object.values(checkPreview(env)).every(Boolean)));
test('rejects a different database tenant on the same shared hostname',()=>assert.equal(checkPreview({...env,DATABASE_URL:env.DATABASE_URL.replace(ref,'unrelated')}).stagingDatabase,false));
test('rejects a different public project, secret key class, and production environment',()=>assert.deepEqual(checkPreview({...env,EXPO_PUBLIC_SUPABASE_URL:'https://example.com',EXPO_PUBLIC_SUPABASE_ANON_KEY:'sb_secret_fixture',VERCEL_ENV:'production',MEALME_DISCOVERY_ENABLED:'1'}),{previewTarget:false,stagingClient:false,clientKeyClass:false,stagingDatabase:true,mealMeDisabled:false}));
