// Live person cut-out for video frames (MediaPipe selfie segmentation, runs in the browser). Needs: npm i @mediapipe/tasks-vision@0.10.14
const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
let segmenter = null, loading = null;
const out = new Map(); // layer id -> { frame, mask }

export function loadVideoCutout() {
    return (loading ??= (async () => {
        const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
        const files = await FilesetResolver.forVisionTasks(WASM);
        segmenter = await ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
    })().catch((e) => { loading = null; throw e; }));
}

/** The frame with everything but the person made transparent. Returns the plain frame until the model has loaded. */
export function cutFrame(source, id) {
    if (!source) return source;
    if (!segmenter) { loadVideoCutout().catch(() => { }); return source; }
    const sw = source.videoWidth || source.displayWidth || source.width, sh = source.videoHeight || source.displayHeight || source.height;
    if (!sw || !sh) return source;
    const s = Math.min(1, 1080 / Math.max(sw, sh)), w = Math.round(sw * s), h = Math.round(sh * s);
    let c = out.get(id);
    if (!c) out.set(id, (c = { frame: document.createElement('canvas'), mask: document.createElement('canvas') }));
    const { frame, mask } = c;
    if (frame.width !== w || frame.height !== h) { frame.width = w; frame.height = h; }
    const g = frame.getContext('2d');
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, w, h); g.drawImage(source, 0, 0, w, h);
    const result = segmenter.segment(frame), m = result.confidenceMasks[0];
    if (mask.width !== m.width || mask.height !== m.height) { mask.width = m.width; mask.height = m.height; }
    const mg = mask.getContext('2d'), img = mg.createImageData(m.width, m.height), a = m.getAsFloat32Array();
    for (let i = 0; i < a.length; i++) img.data[i * 4 + 3] = Math.max(0, Math.min(1, (a[i] - 0.3) / 0.4)) * 255; // firm but soft edge
    mg.putImageData(img, 0, 0);
    result.close();
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(mask, 0, 0, w, h);
    return frame;
}
