import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './database.js';
import { isStagingDatabase } from './database-target.js';
import { configureDurableStore } from './durable-store.js';
const root=path.dirname(fileURLToPath(import.meta.url));
const enabled=process.env.CUISINE_DATABASE==='1'||(process.env.CUISINE_DATABASE!=='0'&&!['test','e2e'].includes(process.env.NODE_ENV));
let database=null;
let opening=null;
let users=0;
function openOptions(){
  return {directory:process.env.CUISINE_DB_DIR||path.join(root,'.runtime','database'),connectionString:process.env.DATABASE_URL,importDirectory:process.env.CUISINE_IMPORT_DIR||(fs.existsSync(path.join(root,'.runtime','import-source'))?fs.readFileSync(path.join(root,'.runtime','import-source'),'utf8').trim():root)};
}
export function retainDatabase(){users+=1;}
export function releaseDatabase(){
  users=Math.max(0,users-1);
  // The hosted function keeps this database object for the life of the instance.
  // Closing it after one request makes the next request fail. An idle connection is returned on its own.
  return Promise.resolve();
}
export function ensureDatabase(){
  if(database)return Promise.resolve(database);
  if(!enabled)return Promise.resolve(null);
  if (process.env.CUISINE_STAGING === '1' && !isStagingDatabase()) {
    return Promise.reject(new Error('The staging database target is not configured.'));
  }
  if(!opening)opening=openDatabase(openOptions()).then(async(opened)=>{configureDurableStore(opened,await opened.documents());database=opened;return database;}).catch((error)=>{opening=null;throw error;});
  return opening;
}
if(enabled){
  try{await ensureDatabase();}
  catch(error){if(!process.env.VERCEL)throw error;console.error('Database did not open:',error?.message||error);}
}
export {database};
