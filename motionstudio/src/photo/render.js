export const FRESH = { rot: 0, flip: false, crop: { x: 0, y: 0, w: 1, h: 1 }, filter: 'none', brightness: 0, contrast: 0, saturation: 0, texts: [] };
// [brightness, contrast, saturation, warmth] added to the sliders; 'sepia' and 'mono' are handled by name
export const FILTERS = { none: [0, 0, 0, 0], vivid: [0, 15, 40, 0], warm: [4, 0, 8, 22], cool: [0, 4, 0, -22], fade: [14, -22, -18, 6], mono: [0, 10, -100, 0], sepia: [4, 0, -100, 0] };

/** Size of the picture after rotation. */
export const turned = (bmp, s) => (s.rot % 2 ? [bmp.height, bmp.width] : [bmp.width, bmp.height]);

function adjust(ctx, w, h, s) { // pixel maths instead of ctx.filter, which Safari does not support
    const [b, c, sat, warm] = FILTERS[s.filter] ?? FILTERS.none;
    const br = (s.brightness + b) * 1.27, k = 1 + (s.contrast + c) / 100, sa = Math.max(0, 1 + (s.saturation + sat) / 100);
    if (!br && k === 1 && sa === 1 && !warm && s.filter !== 'sepia') return;
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
        const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        let r = l + (d[i] - l) * sa, g = l + (d[i + 1] - l) * sa, bl = l + (d[i + 2] - l) * sa;
        if (s.filter === 'sepia') { r = l * 1.07 + 20; g = l * 0.89 + 8; bl = l * 0.69; }
        d[i] = (r - 128) * k + 128 + br + warm; d[i + 1] = (g - 128) * k + 128 + br; d[i + 2] = (bl - 128) * k + 128 + br - warm;
    }
    ctx.putImageData(img, 0, 0);
}

/** Draws the edited photo into `cv`, longest side at most `max`. full = ignore the crop (while choosing one). */
export function draw(cv, bmp, s, max, full = false) {
    const [W, H] = turned(bmp, s), c = full ? FRESH.crop : s.crop;
    const k = Math.min(1, max / Math.max(c.w * W, c.h * H));
    cv.width = Math.max(1, Math.round(c.w * W * k)); cv.height = Math.max(1, Math.round(c.h * H * k));
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.save();
    ctx.translate(-c.x * W * k + (W * k) / 2, -c.y * H * k + (H * k) / 2);
    if (s.flip) ctx.scale(-1, 1);
    ctx.rotate((s.rot * Math.PI) / 2);
    ctx.drawImage(bmp, (-bmp.width * k) / 2, (-bmp.height * k) / 2, bmp.width * k, bmp.height * k);
    ctx.restore();
    adjust(ctx, cv.width, cv.height, s);
    if (full) return;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const t of s.texts) {
        const size = (t.size / 100) * Math.min(cv.width, cv.height);
        ctx.font = `800 ${size}px Inter, "Noto Sans Tamil", system-ui, sans-serif`;
        ctx.lineWidth = size / 10; ctx.strokeStyle = '#0009'; ctx.fillStyle = t.color;
        if (!t.sticker) ctx.strokeText(t.text, t.x * cv.width, t.y * cv.height);
        ctx.fillText(t.text, t.x * cv.width, t.y * cv.height);
    }
}
