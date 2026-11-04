import { defineConfig } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const root=path.resolve(__dirname,'..');
const data=fs.mkdtempSync(path.join(os.tmpdir(),'chefbuddy-verification-'));
export default defineConfig({
 testDir:'./verification',workers:1,timeout:60000,expect:{timeout:15000},
 reporter:[['list'],['json',{outputFile:'verification-results.json'}]],
 use:{baseURL:'http://localhost:19016',channel:'chrome',viewport:{width:1440,height:900},screenshot:'only-on-failure'},
 webServer:[
 {command:'node index.js',cwd:path.join(root,'backend'),port:5579,reuseExistingServer:false,timeout:90000,env:{NODE_ENV:'e2e',PORT:'5579',DATABASE_URL:'',CUISINE_DATABASE:'1',CUISINE_DB_DIR:path.join(data,'db'),CUISINE_IMPORT_DIR:data,DATA_DIR:data,VIDEO_DIR:path.join(data,'videos'),OPENAI_API_KEY:'test-no-provider-calls',ALLOWED_ORIGINS:'http://localhost:19016'}},
 {command:'node scripts/serve-web.cjs',cwd:root,port:19016,reuseExistingServer:false,env:{PORT:'19016',CUISINE_PREVIEW_API_URL:'http://localhost:5579'}}
 ]
});
