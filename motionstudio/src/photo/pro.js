export const CURVE_POINTS = ['blacks', 'shadows', 'mids', 'highlights', 'whites'];
export const CURVES = { Linear: [0, 0, 0, 0, 0], 'S-curve': [0, -18, 0, 18, 0], 'Lifted matte': [30, 10, 0, -5, -15], 'Bright mids': [0, 12, 28, 12, 0], 'Deep shadows': [-10, -28, -10, 0, 0], 'Soft highlights': [0, 0, 0, -18, -25] };
export const BANDS = [['red', 0], ['orange', 30], ['yellow', 60], ['green', 120], ['aqua', 180], ['blue', 225], ['purple', 275], ['pink', 325]];
export const FRAMES = ['White', 'Black', 'Polaroid', 'Rounded', 'Double line', 'Film strip'];
export const COLLAGES = { 'Side by side': [2, 1], Stacked: [1, 2], 'Grid 4': [2, 2], 'Grid 6': [2, 3], 'Grid 9': [3, 3] };

function toHsl(r, g, b) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    if (!d) return [0, 0, l / 255];
    const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, d / (255 - Math.abs(max + min - 255)), l / 255];
}
function toRgb(h, s, l) {
    const f = (n) => { const k = (n + h / 30) % 12; return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
    return [f(0), f(8), f(4)];
}

/** Skin smoothing, tone curve and per-colour changes. */
export function pro(ctx, w, h, s) {
    const smooth = (s.smooth ?? 0) / 100, curve = s.curve ?? CURVES.Linear, hsl = s.hsl ?? {};
    const curved = curve.some(Boolean), coloured = Object.values(hsl).some(v => v.some(Boolean));
    if (!smooth && !curved && !coloured) return;
    let soft = null;
    if (smooth) { // blurred copy made by shrinking and enlarging, which works in every browser
        const small = Object.assign(document.createElement('canvas'), { width: Math.max(1, w >> 2), height: Math.max(1, h >> 2) });
        small.getContext('2d').drawImage(ctx.canvas, 0, 0, small.width, small.height);
        const big = Object.assign(document.createElement('canvas'), { width: w, height: h }), b = big.getContext('2d', { willReadFrequently: true });
        b.imageSmoothingQuality = 'high'; b.drawImage(small, 0, 0, w, h);
        soft = b.getImageData(0, 0, w, h).data;
    }
    const lut = Array.from({ length: 256 }, (_, v) => {
        const p = v / 63.75, i = Math.min(3, Math.floor(p));
        return Math.max(0, Math.min(255, v + (curve[i] + (curve[i + 1] - curve[i]) * (p - i)) * 1.27));
    });
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
        let r = d[i], g = d[i + 1], b = d[i + 2];
        if (soft && r > 60 && g > 30 && b > 15 && r > g && r > b && r - Math.min(g, b) > 12) {
            const edge = Math.max(0, 1 - Math.abs(r - soft[i]) / 40) * smooth; // keeps eyes and edges sharp
            r += (soft[i] - r) * edge; g += (soft[i + 1] - g) * edge; b += (soft[i + 2] - b) * edge;
        }
        if (curved) { r = lut[Math.round(r)]; g = lut[Math.round(g)]; b = lut[Math.round(b)]; }
        if (coloured) {
            const [hue, sat, light] = toHsl(r, g, b);
            if (sat > 0.08) {
                let n = 0; for (let j = 1; j < BANDS.length; j++) if (Math.abs(hue - BANDS[j][1]) < Math.abs(hue - BANDS[n][1])) n = j;
                if (hue > 342) n = 0;
                const v = hsl[BANDS[n][0]];
                if (v) [r, g, b] = toRgb((hue + v[0] * 0.3 + 360) % 360, Math.min(1, Math.max(0, sat * (1 + v[1] / 100))), Math.min(1, Math.max(0, light + (v[2] / 400) * sat)));
            }
        }
        d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
    ctx.putImageData(img, 0, 0);
}

/** Arranges the main photo and the added layers in a grid, each filling its cell. */
export function collage(ctx, w, h, s, images) {
    const [cols, rows] = COLLAGES[s.collage];
    const main = Object.assign(document.createElement('canvas'), { width: w, height: h });
    main.getContext('2d').drawImage(ctx.canvas, 0, 0);
    const pics = [main, ...(s.layers ?? []).map(l => images?.[l.key]).filter(Boolean)];
    const gap = Math.round(Math.min(w, h) * 0.015), cw = (w - gap * (cols + 1)) / cols, ch = (h - gap * (rows + 1)) / rows;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < cols * rows; i++) {
        const p = pics[i % pics.length], k = Math.max(cw / p.width, ch / p.height), sw = cw / k, sh = ch / k;
        ctx.drawImage(p, (p.width - sw) / 2, (p.height - sh) / 2, sw, sh, gap + (i % cols) * (cw + gap), gap + Math.floor(i / cols) * (ch + gap), cw, ch);
    }
}

export function frame(ctx, w, h, name) {
    if (!FRAMES.includes(name)) return;
    const u = Math.min(w, h) * 0.04;
    ctx.save();
    ctx.fillStyle = ctx.strokeStyle = name === 'Black' || name === 'Film strip' ? '#000' : '#fff';
    const border = (t, bottom) => { ctx.fillRect(0, 0, w, t); ctx.fillRect(0, h - bottom, w, bottom); ctx.fillRect(0, 0, t, h); ctx.fillRect(w - t, 0, t, h); };
    if (name === 'White' || name === 'Black') border(u, u);
    if (name === 'Polaroid') border(u, u * 5);
    if (name === 'Rounded') { ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.roundRect?.(u, u, w - 2 * u, h - 2 * u, u * 2); ctx.fill('evenodd'); }
    if (name === 'Double line') { ctx.lineWidth = u / 5; ctx.strokeRect(u, u, w - 2 * u, h - 2 * u); ctx.strokeRect(u * 1.6, u * 1.6, w - 3.2 * u, h - 3.2 * u); }
    if (name === 'Film strip') { border(0, 0); ctx.fillRect(0, 0, w, u * 2); ctx.fillRect(0, h - u * 2, w, u * 2); ctx.fillStyle = '#fff'; for (let x = u / 2; x < w; x += u * 2) { ctx.fillRect(x, u / 2, u, u); ctx.fillRect(x, h - u * 1.5, u, u); } }
    ctx.restore();
}
