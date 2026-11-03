// Starts the upgraded API without touching another process or sharing its files.
const path=require('node:path');const fs=require('node:fs');
fs.mkdirSync(path.join(__dirname,'.runtime'),{recursive:true,mode:0o700});fs.chmodSync(path.join(__dirname,'.runtime'),0o700);
process.chdir(__dirname);
process.env.CUISINE_DATABASE='1';
process.env.PORT=process.env.CUISINE_PORT||'5556';
process.env.VIDEO_DIR=process.env.VIDEO_DIR||path.join(__dirname,'.runtime','videos');
import('./index.js').catch(()=>{console.error('Backend could not start. Check the database configuration and port.');process.exitCode=1;});
