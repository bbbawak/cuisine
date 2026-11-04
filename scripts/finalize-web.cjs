const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
for(const file of ['social-preview.png','robots.txt','sitemap.xml'])fs.copyFileSync(path.join(root,'public',file),path.join(root,'web-build',file));
