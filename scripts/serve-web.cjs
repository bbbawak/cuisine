// Local web preview: avoid stale HTML pointing at bundles removed by a rebuild.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=process.env.CUISINE_PREVIEW_ROOT?path.resolve(process.env.CUISINE_PREVIEW_ROOT):path.resolve(__dirname,'../web-build');
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2'};
http.createServer((req,res)=>{
 if(process.env.CUISINE_PREVIEW_QA==='1'&&req.url==='/__qa/axe.min.js'){
  res.writeHead(200,{'Content-Type':'application/javascript','Cache-Control':'no-store'});
  fs.createReadStream(path.resolve(__dirname,'../e2e/node_modules/axe-core/axe.min.js')).pipe(res);return;
 }
 let name;try{name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400);res.end();return;}
 let file=path.resolve(root,'.'+name);if(!file.startsWith(root+path.sep)&&file!==root){res.writeHead(403);res.end();return;}
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){
  if(path.extname(name)){res.writeHead(404,{'Cache-Control':'no-store'});res.end('Asset not found');return;}
  file=path.join(root,'index.html');
 }
 res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
 if(req.method==='HEAD')res.end();else if(path.extname(file)==='.html'&&process.env.CUISINE_PREVIEW_API_URL){
  const origin=new URL(process.env.CUISINE_PREVIEW_API_URL).origin.replace(/[&"<>]/g,character=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[character]));
  res.end(fs.readFileSync(file,'utf8').replace('<head>',`<head>${process.env.CUISINE_PREVIEW_QA==='1'?'<meta name="chefbuddy-qa" content="1">':''}<meta name="cuisine-api-origin" content="${origin}">`));
 }else fs.createReadStream(file).on('error',()=>res.destroy()).pipe(res);
}).listen(Number(process.env.PORT)||19008,'127.0.0.1',()=>console.log('Cuisine preview ready'));
