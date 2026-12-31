// The browser's initial HTML must never impersonate the application. Use the
// same persisted appearance as ThemeProvider and a real, noninteractive loading state.
const THEME_SCRIPT = `<script id="cuisine-startup-theme">(function(){var choice='light';try{var saved=localStorage.getItem('chefbuddy.theme');if(saved==='light'||saved==='dark'||saved==='system')choice=saved}catch(e){}var scheme=choice==='system'?(typeof matchMedia==='function'&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):choice;var root=document.documentElement;root.dataset.cuisineAppearance=choice;root.dataset.cuisineColorScheme=scheme;root.style.colorScheme=scheme;var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',scheme==='light'?'#FFFFFF':'#000000')})()</script>`;
const STARTUP_CSS = `<style id="cuisine-startup-css">:root{--cuisine-start-bg:#000000;--cuisine-start-fg:#F5F5F7;--cuisine-start-muted:#AEAEB2;color-scheme:dark}:root[data-cuisine-color-scheme="light"]{--cuisine-start-bg:#FFFFFF;--cuisine-start-fg:#1D1D1F;--cuisine-start-muted:#5F5F64;color-scheme:light}html,body,#root{min-height:100%;background:var(--cuisine-start-bg)}body{margin:0;color:var(--cuisine-start-fg)}#cuisine-shell{box-sizing:border-box;min-height:100vh;min-height:100dvh;display:grid;place-content:center;gap:12px;text-align:center;padding:24px;pointer-events:none;font-family:system-ui,sans-serif;color:var(--cuisine-start-muted)}#cuisine-shell strong{font-size:25px;letter-spacing:-.6px;color:var(--cuisine-start-fg)}#cuisine-shell span{font-size:15px;line-height:1.5}</style>`;
const LOADER = '<div id="cuisine-shell" role="status" aria-live="polite"><strong>cuisine.</strong><span>Loading Cuisine…</span></div>';
// The worker is network-first and caches only the offline page. It must not
// interrupt active cooking, shopping, or voice sessions with forced reloads.
const WORKER_BOOT = `<script id="cuisine-sw-boot">(function(){if(!('serviceWorker'in navigator))return;window.addEventListener('load',function(){navigator.serviceWorker.register('/cuisine-sw.js',{updateViaCache:'none'}).catch(function(){})},{once:true})})()</script>`;
function installWebShell(html) {
  // An Expo build contains an empty root. An already finalized build may have
  // either version of our old loading shell; replace that whole owned root.
  // Refuse to silently discard unrelated/prerendered application HTML.
  const rootPattern = /(<div id="root"[^>]*>)([\s\S]*?)(<\/div>\s*(?=<\/body>))/;
  const root = html.match(rootPattern);
  if (!root || (root[2].trim() && !/id="cuisine-shell"/.test(root[2]))) {
    throw new Error('Unexpected browser export root; refusing to replace application markup');
  }
  let next = html.replace(rootPattern, (_all, open, _inner, close) => open + LOADER + close);
  next = next
    .replace(/<style id="cuisine-startup-css">[\s\S]*?<\/style>/g, '')
    .replace(/<script id="cuisine-startup-theme">[\s\S]*?<\/script>/g, '')
    .replace(/<script id="cuisine-sw-boot">[\s\S]*?<\/script>/g, '')
    .replace(/<script>if\("serviceWorker"in navigator\)[\s\S]*?<\/script>/g, '');
  if (!next.includes('http-equiv="Cache-Control"')) next = next.replace('</head>', '<meta http-equiv="Cache-Control" content="no-store, must-revalidate"><meta http-equiv="Pragma" content="no-cache"></head>');
  if (!next.includes('rel="apple-touch-icon"')) next = next.replace('</head>', '<link rel="apple-touch-icon" href="/cuisine-icon-180.png"></head>');
  return next.replace('</head>', STARTUP_CSS + THEME_SCRIPT + WORKER_BOOT + '</head>');
}
module.exports={installWebShell,THEME_SCRIPT,STARTUP_CSS,LOADER,WORKER_BOOT};
