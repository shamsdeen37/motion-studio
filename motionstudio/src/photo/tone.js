// Light and effect tools. All values live in s.tone.
export const LIGHT = [['exposure', -100], ['highlights', -100], ['shadows', -100], ['vibrance', -100], ['clarity', -100], ['dehaze', 0], ['denoise', 0]];
export const EFFECTS = [['focus blur', 0], ['tilt shift', 0], ['glitch', 0], ['pixelate', 0]];

function blurred(src, w, h, long) { // shrink then enlarge, so the blur looks the same at any export size
    const k = Math.min(1, long / Math.max(w, h));
    const make = (a, b) => Object.assign(document.createElement('canvas'), { width: a, height: b });
    const small = make(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), big = make(w, h);
    small.getContext('2d').drawImage(src, 0, 0, small.width, small.height);
    const c = big.getContext('2d', { willReadFrequently: true });
    c.imageSmoothingQuality = 'high'; c.drawImage(small, 0, 0, w, h);
    return c.getImageData(0, 0, w, h).data;
}

export function tone(ctx, w, h, s) {
    const t = s.tone ?? {};
    if (!Object.values(t).some(Boolean)) return;
    const v = (k) => (t[k] ?? 0) / 100;
    const soft = v('clarity') ? blurred(ctx.canvas, w, h, 200) : null;
    const far = v('focus blur') || v('tilt shift') ? blurred(ctx.canvas, w, h, 260 - 190 * Math.max(v('focus blur'), v('tilt shift'))) : null;
    const img = ctx.getImageData(0, 0, w, h), d = img.data, src = v('denoise') || v('glitch') ? d.slice() : null;
    const gain = 2 ** v('exposure'), haze = v('dehaze') * 40, shift = Math.round(v('glitch') * w * 0.03) * 4, row = w * 4;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
        let p = [d[i], d[i + 1], d[i + 2]];
        if (shift) { if (x * 4 >= shift) p[0] = src[i - shift]; if (x * 4 + shift < row) p[2] = src[i + shift + 2]; }
        if (v('denoise') && x && y && x < w - 1 && y < h - 1) p = p.map((c, j) => {
            const a = (src[i + j - 4] + src[i + j + 4] + src[i + j - row] + src[i + j + row]) / 4;
            return Math.abs(a - c) < 30 ? c + (a - c) * v('denoise') : c; // leaves strong edges alone
        });
        if (soft) p = p.map((c, j) => c + (c - soft[i + j]) * v('clarity'));
        const l = 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2], n = Math.min(1, Math.max(0, l / 255));
        const lift = v('shadows') * 80 * (1 - n) ** 2 + v('highlights') * 80 * n ** 2;
        const sat = 1 + v('vibrance') * (1 - (Math.max(...p) - Math.min(...p)) / 255) + v('dehaze') * 0.2;
        p = p.map(c => (l + (c - l) * sat) * gain + lift);
        if (haze) p = p.map(c => ((c - haze) * 255) / (255 - haze));
        if (far) {
            const dy = y / h - 0.5, dist = v('focus blur') ? Math.hypot(x / w - 0.5, dy) : Math.abs(dy);
            const m = Math.min(1, Math.max(0, (dist - 0.18) / 0.22));
            p = p.map((c, j) => c + (far[i + j] - c) * m);
        }
        d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2];
    }
    ctx.putImageData(img, 0, 0);
    if (v('pixelate')) {
        const k = 1 / (1 + v('pixelate') * Math.max(w, h) / 40);
        const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) });
        c.getContext('2d').drawImage(ctx.canvas, 0, 0, c.width, c.height);
        ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(c, 0, 0, w, h); ctx.restore();
    }
}
