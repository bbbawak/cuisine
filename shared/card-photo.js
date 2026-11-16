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

export function localVariant(uri, cssWidth = 480) {
  const match = String(uri || '').match(LOCAL_PHOTO);
  if (!match) return '';
  const wanted = Math.min(1280, Math.max(120, Math.round((Number(cssWidth) || 480) * 2)));
  const width = MANAGED_WIDTHS.find((size) => size >= wanted) || 1280;
  return `/photos/sized/${match[1]}-w${width}.webp`;
}

export function cardPhoto(uri, cssWidth = 480) {
  const source = String(uri || '');
  if (!source) return source;
  const wanted = Math.min(1280, Math.max(120, Math.round((Number(cssWidth) || 480) * 2)));
  if (MANAGED_NAME.test(source)) {
    const width = MANAGED_WIDTHS.find((size) => size >= wanted) || 1280;
    return source.replace(MANAGED_NAME, (_, query = '') => `-w${width}.webp${query}`);
  }
  const px = COMMONS_WIDTHS.find((size) => size >= wanted) || 1280;
  let url;
  try { url = new URL(source); } catch { return source; }
  if (url.hostname !== 'upload.wikimedia.org' && url.hostname !== 'thumb.wikimedia.org') return source;
  const sized = url.pathname.match(/\/(\d+)px-[^/]+$/);
  if (sized) {
    const current = Number(sized[1]);
    if (current <= px + 80) return source;
    url.pathname = url.pathname.replace(`/${current}px-`, `/${px}px-`);
    return url.toString();
  }
  const original = url.pathname.match(/\/wikipedia\/commons\/([0-9a-f]\/[0-9a-f]{2})\/([^/]+)$/i);
  if (!original) return source;
  url.hostname = 'upload.wikimedia.org';
  url.pathname = `/wikipedia/commons/thumb/${original[1]}/${original[2]}/${px}px-${decodeURIComponent(original[2])}`;
  return url.toString();
}
