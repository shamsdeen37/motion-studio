/** Green/blue screen: returns a copy of the picture with the key colour made transparent. chroma: { color, tolerance, soft } */
const cache = new Map();
const cbcr = (r, g, b) => [-0.169 * r - 0.331 * g + 0.5 * b, 0.5 * r - 0.419 * g - 0.081 * b];

export function chromaKey(src, ck, id, live) {
    const sw = src.videoWidth || src.width, sh = src.videoHeight || src.height;
    const sig = `${ck.color}|${ck.tolerance}|${ck.soft}`, hit = cache.get(id);
    if (!live && hit?.src === src && hit.sig === sig) return hit.c;
    const k = Math.min(1, 1280 / Math.max(sw, sh)), w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
    const c = hit?.c ?? document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return src;
    g.drawImage(src, 0, 0, w, h);
    const img = g.getImageData(0, 0, w, h), d = img.data, hex = parseInt((ck.color ?? '#00ff00').slice(1), 16);
    const [kb, kr] = cbcr(hex >> 16, (hex >> 8) & 255, hex & 255), lo = (ck.tolerance ?? 0.3) * 180, range = Math.max(1, (ck.soft ?? 0.1) * 180);
    for (let i = 0; i < d.length; i += 4) {
        const [b, r] = cbcr(d[i], d[i + 1], d[i + 2]), a = (Math.hypot(b - kb, r - kr) - lo) / range;
        if (a < 1) d[i + 3] *= Math.max(0, a);
    }
    g.putImageData(img, 0, 0);
    cache.set(id, { src, sig, c });
    return c;
}

const brushed = new Map();
/** Hand brush on top of the key. strokes: [{ restore, r, pts: [[x, y]] }] in fractions of the source picture. */
export function eraseStrokes(pic, original, strokes, id, live, sig = '') {
    const key = sig + JSON.stringify(strokes), hit = brushed.get(id);
    if (!live && hit?.original === original && hit.key === key) return hit.c;
    const sw = pic.videoWidth || pic.naturalWidth || pic.width, sh = pic.videoHeight || pic.naturalHeight || pic.height;
    const k = Math.min(1, 1280 / Math.max(sw, sh)), c = hit?.c ?? document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
    const g = c.getContext('2d');
    if (!g) return pic;
    g.drawImage(pic, 0, 0, c.width, c.height);
    const full = document.createElement('canvas');
    full.width = c.width; full.height = c.height;
    full.getContext('2d').drawImage(original, 0, 0, c.width, c.height);
    const back = g.createPattern(full, 'no-repeat');
    g.lineCap = g.lineJoin = 'round';
    for (const s of strokes) {
        g.globalCompositeOperation = s.restore ? 'source-over' : 'destination-out';
        g.strokeStyle = s.restore ? back : '#000';
        g.lineWidth = s.r * 2 * c.width;
        g.beginPath();
        s.pts.forEach(([x, y], i) => (i ? g.lineTo(x * c.width, y * c.height) : g.moveTo(x * c.width, y * c.height)));
        g.lineTo(s.pts.at(-1)[0] * c.width + 0.01, s.pts.at(-1)[1] * c.height);
        g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    brushed.set(id, { original, key, c });
    return c;
}
