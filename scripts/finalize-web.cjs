const fs = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const build = process.env.CUISINE_WEB_OUTPUT_DIR ? path.resolve(process.env.CUISINE_WEB_OUTPUT_DIR) : path.join(root, 'web-build');
const photoSource = path.join(root, 'web', 'photos');
if (fs.existsSync(photoSource)) {
  fs.cpSync(photoSource, path.join(build, 'photos'), { recursive: true });
  // Small copies for cards. A failure here leaves the originals in place, which still work.
  require('node:child_process').spawnSync(process.execPath, [path.join(__dirname, 'photo-variants.cjs'), path.join(build, 'photos', 'sized')], { stdio: 'inherit' });
}
for (const file of ['social-preview.png', 'robots.txt', 'sitemap.xml']) fs.copyFileSync(path.join(root, 'public', file), path.join(build, file));

fs.copyFileSync(path.join(root, 'public', 'offline.html'), path.join(build, 'offline.html'));
const iconSource = path.join(root, 'assets', 'icon.png');
require('node:child_process').execFileSync(process.execPath, ['-e', `
  const sharp = require(process.argv[1]);
  const [source, folder] = process.argv.slice(2);
  Promise.all([180, 192, 512].map(size => sharp(source).resize(size, size).png().toFile(folder + '/cuisine-icon-' + size + '.png')))
    .catch(error => { console.error(error); process.exitCode = 1; });
`, require.resolve('sharp', { paths: [path.join(root, 'backend')] }), iconSource, build]);
const manifestPath = path.join(build, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
Object.assign(manifest, {
  id: '/', scope: '/', start_url: '/home', display: 'standalone', orientation: 'any',
  name: 'Cuisine', short_name: 'Cuisine', background_color: '#FAFAF8', theme_color: '#234736',
  prefer_related_applications: false,
  icons: [192, 512].map(size => ({ src: `/cuisine-icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' })),
});
delete manifest.related_applications;
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

const media = path.join(build, 'static', 'media');
const faces = fs.existsSync(media) ? fs.readdirSync(media).filter((name) => /^(?:Figtree|Fraunces)_.+\.ttf$/.test(name)) : [];
const fontCss = faces.map((name) => `@font-face{font-family:${name.split('.')[0]};src:url(/static/media/${name}) format('truetype');font-display:swap;font-weight:${name.includes('700') ? 700 : name.includes('600') ? 600 : name.includes('500') ? 500 : 400};font-style:normal}`).join('');
const preload = faces.map((name) => `<link rel="preload" href="/static/media/${name}" as="font" type="font/ttf" crossorigin>`).join('');
const shell = `<style>body{background:#FAFAF8;color:#234736;margin:0}${fontCss}#cuisine-shell{min-height:100vh;box-sizing:border-box;font-family:Figtree_400Regular,system-ui,sans-serif;padding:20px 20px 96px;max-width:1180px;margin:0 auto}#cuisine-shell .mark{font-family:Figtree_700Bold,system-ui,sans-serif;font-size:22px;letter-spacing:-.6px;color:#234736}#cuisine-shell h1{margin:36px 0 0;font-family:Figtree_700Bold,system-ui,sans-serif;font-size:34px;line-height:39px;letter-spacing:-1px;font-weight:700;color:#234736}#cuisine-shell p{margin:10px 0 0;color:#5C6A62;font-size:18px;line-height:26px}#cuisine-shell .search{margin-top:22px;min-height:56px;border-radius:999px;background:#fff;border:1px solid #E4E1D6;display:flex;align-items:center;justify-content:space-between;padding:0 6px 0 18px;color:#5C6A62;font-size:16px}#cuisine-shell .search b{width:44px;height:44px;border-radius:22px;background:#234736}#cuisine-shell .chips{display:flex;gap:8px;margin-top:14px;overflow:hidden}#cuisine-shell .chip{flex:none;min-height:44px;border-radius:22px;border:0;background:#E7EEE8;padding:0 18px;display:flex;align-items:center;color:#234736;font-family:Figtree_600SemiBold,system-ui,sans-serif;font-size:15px}#cuisine-shell nav{position:fixed;left:0;right:0;bottom:0;display:flex;justify-content:space-around;background:#fff;border-top:1px solid #E4E1D6;padding:14px 8px calc(14px + env(safe-area-inset-bottom));font-size:12px;color:#5C6A62}#cuisine-shell nav b{color:#234736;font-weight:700}</style>${preload}<div id="cuisine-shell" aria-hidden="true"><div class="mark">cuisine.</div><h1>What are we cooking today?</h1><p>Explore flavors from everywhere. Cook with confidence.</p><div class="search"><span>Dish, ingredient, or idea...</span><b></b></div><div class="chips"><span class="chip">30-minute meals</span><span class="chip">Explore countries</span><span class="chip">My ingredients</span></div><nav><b>Home</b><span>Discover</span><span>Chloe</span><span>Community</span><span>You</span></nav></div>`;

// The front page data starts downloading while the app code is still loading, instead of after it has started.
const early = `<link rel="preconnect" href="https://upload.wikimedia.org"><link rel="preconnect" href="https://thumb.wikimedia.org"><script>(function(){try{var p=location.pathname;if(p!=='/'&&!/^\\/home\\/?$/.test(p))return;var h=new Date().getHours();var u='/api/home/feed?hour='+(h>=4&&h<11?8:h>=11&&h<14?13:19);var q=fetch(u).then(function(r){return r.ok?r.json():Promise.reject(new Error('feed'))});q.catch(function(){});window.__homeFeed={url:u,promise:q}}catch(e){}})()</script>`;
const indexPath = path.join(build, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
html = html.replace(/<div id="cuisine-shell">[\s\S]*?<\/div>\s*(?=<div id="root">|<script|<\/body>)/, '');
if (!html.includes('id="cuisine-shell"')) {
  const routeGuard = '<script>if(!/^\\/(?:home\\/?)?$/.test(location.pathname))document.getElementById("cuisine-shell")?.remove();</script>';
  html = html.replace('<div id="root"></div>', `<div id="root">${shell}${routeGuard}</div>`);
}
html = html.replace(/(?:<link rel="preconnect" href="https:\/\/(?:upload|thumb)\.wikimedia\.org">)*<script>\(function\(\)\{try\{var p=location\.pathname[\s\S]*?<\/script>/, '');
html = html.replace('</head>', `${early}</head>`);
html = html.replace(/<title>[^<]*<\/title>/, '<title>Cuisine — Find a meal. Cook with confidence.</title>');
html = html.replace(/(property="og:title" content=")[^"]+(")/, '$1Cuisine — Find a meal. Cook with confidence.$2');
html = html.replace(/(name="twitter:title" content=")[^"]+(")/, '$1Cuisine — Find a meal. Cook with confidence.$2');
// Bust stale shells so Chloe Mode picks up conversation routing after deploy.
if (!html.includes('http-equiv="Cache-Control"')) {
  html = html.replace('</head>', '<meta http-equiv="Cache-Control" content="no-store, must-revalidate"><meta http-equiv="Pragma" content="no-cache"></head>');
}
const swBoot = '<script>if("serviceWorker"in navigator)window.addEventListener("load",()=>{let once=false;navigator.serviceWorker.addEventListener("controllerchange",()=>{if(once)return;once=true;location.reload()});navigator.serviceWorker.register("/cuisine-sw.js").then(reg=>{const wake=worker=>{if(worker)worker.postMessage({type:"CUISINE_ACTIVATE_UPDATE"})};if(reg.waiting)wake(reg.waiting);reg.addEventListener("updatefound",()=>{const next=reg.installing;if(!next)return;next.addEventListener("statechange",()=>{if(next.state==="installed")wake(next)})})}).catch(()=>{})});</script>';
html = html.replace(/<script>if\("serviceWorker"in navigator\)[\s\S]*?<\/script>/, swBoot);
if (!html.includes('/cuisine-sw.js')) {
  html = html.replace('</head>', `<link rel="apple-touch-icon" href="/cuisine-icon-180.png">${swBoot}</head>`);
}
fs.writeFileSync(indexPath, html);
const release = createHash('sha256').update(html).update(fs.readFileSync(path.join(build, 'offline.html'))).digest('hex').slice(0, 16);
const worker = fs.readFileSync(path.join(root, 'public', 'cuisine-sw.js'), 'utf8');
fs.writeFileSync(path.join(build, 'cuisine-sw.js'), worker.replace('__RELEASE__', release));
