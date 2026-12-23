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
