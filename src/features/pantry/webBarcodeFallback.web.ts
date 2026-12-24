import type { WebProductDetector } from '../../../shared/pantry-barcode';

type WorkerReply = { ready?: boolean; error?: boolean; values?: { rawValue: string }[] };

export async function createWebBarcodeFallback(signal: AbortSignal): Promise<WebProductDetector | null> {
  if (signal.aborted || !window.Worker || !window.WebAssembly) return null;
  let worker: Worker;
  try { worker = new Worker(new URL('./webBarcodeWorker.web.ts', import.meta.url), { name: 'pantry-products' }); }
  catch { return null; }
  let pending: { finish: (message: WorkerReply) => void; timer: number } | null = null;
  let alive = true;
  function dispose() {
    if (!alive) return;
    alive = false;
    signal.removeEventListener('abort', dispose);
    worker.terminate();
    pending?.finish({ error: true });
  }
  signal.addEventListener('abort', dispose, { once: true });
  worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => pending?.finish(data);
  worker.onerror = dispose;
  function request(timeout: number, image?: ImageData) {
    return new Promise<WorkerReply>((resolve) => {
      if (!alive || pending) { resolve({ error: true }); return; }
      pending = {
        timer: window.setTimeout(dispose, timeout),
        finish: (reply) => {
          if (pending) window.clearTimeout(pending.timer);
          pending = null;
          resolve(reply);
        },
      };
      if (image) {
        try { worker.postMessage(image, [image.data.buffer as ArrayBuffer]); }
        catch { dispose(); }
      }
    });
  }
  if (!(await request(7000)).ready) { dispose(); return null; }
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) { dispose(); return null; }
  return {
    dispose,
    async detect(video) {
      if (!video.videoWidth || !video.videoHeight) return [];
      const scale = Math.min(1, 640 / video.videoWidth, 480 / video.videoHeight);
      const width = Math.max(1, Math.round(video.videoWidth * scale));
      const height = Math.max(1, Math.round(video.videoHeight * scale));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      context.drawImage(video, 0, 0, width, height);
      const reply = await request(1800, context.getImageData(0, 0, width, height));
      if (reply.error) throw new Error('The local barcode reader stopped.');
      return reply.values || [];
    },
  };
}
