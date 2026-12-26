/**
 * Background removal that does not freeze the page.
 *
 * What changed compared with calling removeBackground() directly:
 *  - the photo is shrunk to MAX_SIDE first (a 12 MP phone photo is ~10x slower for no visible gain)
 *  - EXIF rotation is baked in while shrinking, so the cutout always lines up with its photo
 *  - the model is 'isnet_fp16' (the old 'isnet' is the biggest and slowest one)
 *  - inference runs in a web worker (proxyToWorker) and on the GPU when the browser has WebGPU
 *  - jobs run one at a time, so uploading 3 photos never starts 3 models at once
 *  - the same File is never processed twice
 *  - progress is reported as { phase: 'prepare' | 'download' | 'process', pct: 0..100 }
 *
 * If a faster mode fails on a device, it quietly falls back to the next, safer one.
 */

import { isIOS } from '../media/device';
import { guarded } from '../cache/crashGuard';

const MAX_SIDE = isIOS ? 1024 : 1536;
const MODEL = isIOS ? 'isnet_quint8' : 'isnet_fp16'; // the smaller model: Safari kills the tab on the bigger one

const jobs = new WeakMap();      // File -> Promise<File> (de-duplicates repeat requests)
let chain = Promise.resolve();   // serial queue

const nextPaint = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

async function shrink(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const s = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * s)), h = Math.max(1, Math.round(bmp.height * s));
    let blob;
    if (typeof OffscreenCanvas !== 'undefined') {
        const c = new OffscreenCanvas(w, h);
        c.getContext('2d').drawImage(bmp, 0, 0, w, h);
        blob = await c.convertToBlob({ type: 'image/png' });
    } else {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(bmp, 0, 0, w, h);
        blob = await new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Could not prepare the image'))), 'image/png'));
    }
    bmp.close();
    return blob;
}

/** Turns the library's (key, current, total) callbacks into one simple { phase, pct }. */
function tracker(onProgress) {
    const dl = new Map();
    return (key, cur, total) => {
        if (String(key).startsWith('fetch:')) {
            dl.set(key, [cur, total]);
            let c = 0, t = 0;
            dl.forEach(([a, b]) => { c += a; t += b; });
            onProgress({ phase: 'download', pct: t ? Math.min(99, Math.round((c / t) * 100)) : 0 });
        } else {
            onProgress({ phase: 'process', pct: total ? Math.min(99, Math.round((cur / total) * 100)) : 0 });
        }
    };
}

async function work(file, onProgress) {
    onProgress({ phase: 'prepare', pct: 0 });
    await nextPaint();                                   // let the loader appear before any heavy work
    const { removeBackground } = await import('@imgly/background-removal');
    const input = await shrink(file);

    const gpu = !isIOS && typeof navigator !== 'undefined' && !!navigator.gpu;
    const attempts = [
        ...(gpu ? [{ device: 'gpu', proxyToWorker: true }] : []),
        { device: 'cpu', proxyToWorker: true },
        { device: 'cpu', proxyToWorker: false },         // last resort, same as before but with the small input
    ];
    let lastErr;
    for (const a of attempts) {
        try {
            const blob = await removeBackground(input, { model: MODEL, output: { format: 'image/png' }, progress: tracker(onProgress), ...a });
            onProgress({ phase: 'process', pct: 100 });
            return new File([blob], file.name.replace(/\.[^.]+$/, '') + '-cutout.png', { type: 'image/png' });
        } catch (e) { lastErr = e; }
    }
    throw lastErr;
}

/** Resolves to a transparent PNG File. Safe to call many times; work is queued and cached per File. */
export function removeBg(file, onProgress = () => { }) {
    let job = jobs.get(file);
    if (!job) {
        job = chain.then(() => guarded('cutout', () => work(file, onProgress)));
        chain = job.catch(() => { });
        jobs.set(file, job);
        job.catch(() => jobs.delete(file));              // a failed job can be retried
    }
    return job;
}
