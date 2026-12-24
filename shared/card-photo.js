// Commons only serves thumbnail widths from a fixed list. Other widths return an error page.
const COMMONS_WIDTHS = [120, 250, 330, 500, 960, 1280];

// Card photos ask Wikimedia for a size near the slot. A 248px card does not download a 1280px file.
// Pictures made by the image pipeline come in three widths with the width in the file name (`-w320.webp`,
// `-w640.webp`, `-w1280.webp`). A slot gets the smallest file that is still sharp at twice its width.
const MANAGED_WIDTHS = [320, 640, 1280];
const MANAGED_NAME = /-w(?:320|640|1280)\.webp(\?.*)?$/;

// Pictures shipped in web/photos are 1 to 2 MB each. The web build writes small copies next to them
// (`/photos/sized/<file name>-w320.webp`, for example `jollof.png-w320.webp`, `-w640.webp`, `-w1280.webp`, see scripts/photo-variants.cjs).
// A browser app needs the small file at a card size. A caller that cannot confirm the copy exists falls back to the original.
const LOCAL_PHOTO = /^\/photos\/([^/?#]+\.(?:png|jpe?g))(\?.*)?$/i;

// Pick a shipped WebP width for a CSS slot. Recipe cards are ~300–400px wide; multiplying by 2
// used to push a 360px card to 1280px (and ~180 KB) instead of a sharp 640px copy (~70 KB).
function managedWidth(cssWidth = 320) {
  const css = Math.min(1280, Math.max(120, Number(cssWidth) || 320));
  if (css <= 180) return 320;
  // Two-column cards are often ~480 CSS px. Keep them on the 640 WebP (~70 KB) instead of 1280 (~180 KB).
  if (css <= 560) return 640;
  return 1280;
}

function commonsWidth(cssWidth = 320) {
  const wanted = Math.min(1280, Math.max(120, Math.round((Number(cssWidth) || 320) * 2)));
  return COMMONS_WIDTHS.find((size) => size >= wanted) || 1280;
}

export function localVariant(uri, cssWidth = 320) {
  const match = String(uri || '').match(LOCAL_PHOTO);
  if (!match) return '';
  const width = managedWidth(cssWidth);
  return `/photos/sized/${match[1]}-w${width}.webp`;
}

export function cardPhoto(uri, cssWidth = 320) {
  const source = String(uri || '');
  if (!source) return source;
  // Signed or tokenized managed URLs are not interchangeable across widths.
  if (MANAGED_NAME.test(source) && !source.includes('?')) {
    const width = managedWidth(cssWidth);
    return source.replace(MANAGED_NAME, (_, query = '') => `-w${width}.webp${query}`);
  }
  const px = commonsWidth(cssWidth);
  let url;
  try { url = new URL(source); } catch { return source; }
  if (url.hostname !== 'upload.wikimedia.org' && url.hostname !== 'thumb.wikimedia.org') return source;
  // Tracking query strings break some Commons thumbnail replies — keep a clean image URL.
  url.search = '';
  url.hash = '';
  const sized = url.pathname.match(/\/(\d+)px-[^/]+$/);
  if (sized) {
    const current = Number(sized[1]);
    if (current <= px + 80) return url.toString();
    url.pathname = url.pathname.replace(`/${current}px-`, `/${px}px-`);
    return url.toString();
  }
  const original = url.pathname.match(/\/wikipedia\/commons\/([0-9a-f]\/[0-9a-f]{2})\/([^/]+)$/i);
  if (!original) return url.toString();
  url.hostname = 'upload.wikimedia.org';
  url.pathname = `/wikipedia/commons/thumb/${original[1]}/${original[2]}/${px}px-${decodeURIComponent(original[2])}`;
  return url.toString();
}


// Web uses same-origin assets. React Native needs an absolute address for server-relative paths.
export function photoCandidates(uri, cssWidth = 320, { web = true, origin = '' } = {}) {
  const original = String(uri || '').trim();
  if (!original) return [];
  const source = !web && origin && /^\/(?!\/)/.test(original)
    ? `${origin.replace(/\/+$/, '')}${original}`
    : original;
  const candidates = [web && localVariant(source, cssWidth), web && localVariant(source, 160), cardPhoto(source, cssWidth), source];
  return [...new Set(candidates.filter(Boolean))];
}
