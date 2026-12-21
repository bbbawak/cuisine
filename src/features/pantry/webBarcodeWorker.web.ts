import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';

// Webpack emits this locked reader-only binary beside our other static assets.
// Never let the reader fall back to its package's third-party CDN.
const wasm = new URL('zxing-wasm/reader/zxing_reader.wasm', import.meta.url);
const worker = globalThis as unknown as {
  location: { origin: string };
  postMessage: (value: unknown) => void;
  onmessage: ((event: MessageEvent<ImageData>) => void) | null;
};

if (wasm.origin !== worker.location.origin) throw new Error('Barcode reader must stay on this site.');

const initialized = fetch(wasm, { credentials: 'same-origin', redirect: 'error' }).then(async (response) => {
  if (!response.ok) throw new Error('The barcode reader could not be loaded.');
  const bytes = await response.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > 1_048_576) throw new Error('The barcode reader has an unexpected size.');
  // Pass the binary directly, so Emscripten does not retry a failed load in another fetch mode.
  return prepareZXingModule({
    overrides: { wasmBinary: bytes, locateFile: () => wasm.href },
    fireImmediately: true,
  });
});
void initialized.then(() => worker.postMessage({ ready: true }), () => worker.postMessage({ error: true }));

let busy = false;
worker.onmessage = ({ data: image }) => {
  if (busy || !image || !Number.isInteger(image.width) || !Number.isInteger(image.height) ||
    image.width < 1 || image.width > 640 || image.height < 1 || image.height > 480 ||
    image.data?.length !== image.width * image.height * 4) {
    worker.postMessage({ error: true });
    return;
  }
  busy = true;
  void initialized.then(() => readBarcodes(image, {
    formats: ['EAN-8', 'EAN-13', 'UPC-A', 'UPC-E', 'Code128'],
    maxNumberOfSymbols: 1, tryHarder: false, tryRotate: true, tryInvert: false, tryDownscale: false,
  })).then((result) => worker.postMessage({ values: result.map((item) => ({ rawValue: item.text })) }),
    () => worker.postMessage({ error: true })).finally(() => { busy = false; });
};
