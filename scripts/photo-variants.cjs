// Writes small WebP copies of every picture in web/photos for the web build.
// Cards show a picture at 250 to 600 px, and the originals are 1 to 2 MB each, so a page of cards downloaded
// tens of megabytes. The widths match shared/card-photo.js. A copy is never larger than its source.
// Usage: node scripts/photo-variants.cjs [outputDir]   (default: web-build/photos/sized)
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'web', 'photos');
const target = path.resolve(process.argv[2] || path.join(root, 'web-build', 'photos', 'sized'));
const WIDTHS = [320, 640, 1280];

let sharp;
try { sharp = require(path.join(root, 'backend', 'node_modules', 'sharp')); } catch {
  try { sharp = require('sharp'); } catch { sharp = null; }
}
if (!sharp) {
  console.warn('photo-variants: sharp is not installed, so pictures stay full size.');
  process.exit(0);
}

async function main() {
  fs.mkdirSync(target, { recursive: true });
  const files = fs.readdirSync(source).filter((name) => /\.(?:png|jpe?g)$/i.test(name)).sort();
  let made = 0;
  let bytes = 0;
  let from = 0;
  const queue = [...files];
  async function worker() {
    for (let name = queue.shift(); name; name = queue.shift()) {
      // The extension stays in the name because a recipe can have both x.png and x.jpg.
      const base = name;
      const input = path.join(source, name);
      const stat = fs.statSync(input);
      from += stat.size;
      const meta = await sharp(input).metadata();
      for (const width of WIDTHS) {
        const out = path.join(target, `${base}-w${width}.webp`);
        if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= stat.mtimeMs) { bytes += fs.statSync(out).size; continue; }
        // A 1024 px picture is not stretched to 1280. The largest copy is the original size.
        const size = Math.min(width, meta.width || width);
        await sharp(input).rotate().resize({ width: size, withoutEnlargement: true }).webp({ quality: width >= 1280 ? 80 : 76, effort: 4 }).toFile(out);
        bytes += fs.statSync(out).size;
        made += 1;
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  console.log(`photo-variants: ${files.length} pictures, ${made} copies written, ${(from / 1e6).toFixed(0)} MB of originals, ${(bytes / 1e6).toFixed(0)} MB of copies in ${target}`);
}

main().catch((error) => { console.error('photo-variants failed:', error.message); process.exit(1); });
