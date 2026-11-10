// Commons only serves thumbnail widths from a fixed list. Other widths return an error page.
const COMMONS_WIDTHS = [120, 250, 330, 500, 960, 1280];

// Card photos ask Wikimedia for a size near the slot. A 248px card does not download a 1280px file.
export function cardPhoto(uri, cssWidth = 480) {
  const source = String(uri || '');
  if (!source) return source;
  const wanted = Math.min(1280, Math.max(120, Math.round((Number(cssWidth) || 480) * 2)));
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
