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
  name: 'Cuisine', short_name: 'Cuisine', background_color: '#111113', theme_color: '#111113',
  prefer_related_applications: false,
  icons: [192, 512].map(size => ({ src: `/cuisine-icon-${size}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose: 'any' })),
});
delete manifest.related_applications;
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

const { installWebShell } = require('./web-shell.cjs');
const media = path.join(build, 'static', 'media');
const faces = fs.existsSync(media) ? fs.readdirSync(media).filter(name => /^(?:Figtree|Fraunces)_.+\.ttf$/.test(name)) : [];

// The front page data starts downloading while the app code is still loading, instead of after it has started.
const early = `<link rel="preconnect" href="https://upload.wikimedia.org"><link rel="preconnect" href="https://thumb.wikimedia.org"><script>(function(){try{var p=location.pathname;if(p!=='/'&&!/^\\/home\\/?$/.test(p))return;var h=new Date().getHours();var u='/api/home/feed?hour='+(h>=4&&h<11?8:h>=11&&h<14?13:19);var q=fetch(u).then(function(r){return r.ok?r.json():Promise.reject(new Error('feed'))});q.catch(function(){});window.__homeFeed={url:u,promise:q}}catch(e){}})()</script>`;
const indexPath = path.join(build, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');
html = installWebShell(html);
// Keep the current app font preloads, without an obsolete mock UI in the root.
for (const name of faces) {
  if (!html.includes(`href="/static/media/${name}"`)) html = html.replace('</head>', `<link rel="preload" href="/static/media/${name}" as="font" type="font/ttf" crossorigin></head>`);
}
html = html.replace(/(?:<link rel="preconnect" href="https:\/\/(?:upload|thumb)\.wikimedia\.org">)*<script>\(function\(\)\{try\{var p=location\.pathname[\s\S]*?<\/script>/, '');
html = html.replace('</head>', `${early}</head>`);
html = html.replace(/<title>[^<]*<\/title>/, '<title>Cuisine — Find a meal. Cook with confidence.</title>');
html = html.replace(/(property="og:title" content=")[^"]+(")/, '$1Cuisine — Find a meal. Cook with confidence.$2');
html = html.replace(/(name="twitter:title" content=")[^"]+(")/, '$1Cuisine — Find a meal. Cook with confidence.$2');
fs.writeFileSync(indexPath, html);
const release = createHash('sha256').update(html).update(fs.readFileSync(path.join(build, 'offline.html'))).digest('hex').slice(0, 16);
const worker = fs.readFileSync(path.join(root, 'public', 'cuisine-sw.js'), 'utf8');
fs.writeFileSync(path.join(build, 'cuisine-sw.js'), worker.replace('__RELEASE__', release));
