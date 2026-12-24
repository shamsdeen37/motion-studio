// Brush, eraser and spot heal are applied to the original picture, so they stay in place after crop, rotate and flip.
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
let cache = {};

/** Point on the shown picture (0..1) -> point on the original picture (0..1). */
export function toSource(x, y, bmp, s) {
    const [W, H] = s.rot % 2 ? [bmp.height, bmp.width] : [bmp.width, bmp.height];
    let dx = (s.crop.x + x * s.crop.w - 0.5) * W;
    const dy = (s.crop.y + y * s.crop.h - 0.5) * H, a = (-s.rot * Math.PI) / 2;
    if (s.flip) dx = -dx;
    return [(dx * Math.cos(a) - dy * Math.sin(a)) / bmp.width + 0.5, (dx * Math.sin(a) + dy * Math.cos(a)) / bmp.height + 0.5];
}

/** Covers a spot with the nearby patch whose surroundings match best. */
function heal(ctx, x, y, r) {
    const size = Math.ceil(r * 2), at = (px, py) => ctx.getImageData(Math.round(px), Math.round(py), 1, 1).data;
    const ring = [...Array(12)].map((_, i) => [Math.cos((i * Math.PI) / 6) * r * 1.3, Math.sin((i * Math.PI) / 6) * r * 1.3]);
    const want = ring.map(([a, b]) => at(x + a, y + b));
    let best = null;
    for (let i = 0; i < 8; i++) {
        const ox = Math.cos((i * Math.PI) / 4) * r * 2.5, oy = Math.sin((i * Math.PI) / 4) * r * 2.5;
        const cx = x + ox, cy = y + oy;
        if (cx < r || cy < r || cx > ctx.canvas.width - r || cy > ctx.canvas.height - r) continue;
        const score = ring.reduce((sum, [a, b], n) => { const p = at(cx + a, cy + b); return sum + Math.abs(p[0] - want[n][0]) + Math.abs(p[1] - want[n][1]) + Math.abs(p[2] - want[n][2]); }, 0);
        if (!best || score < best.score) best = { cx, cy, score };
    }
    if (!best) return;
    const patch = canvas(size, size), p = patch.getContext('2d');
    p.drawImage(ctx.canvas, best.cx - r, best.cy - r, size, size, 0, 0, size, size);
    const soft = p.createRadialGradient(r, r, r * 0.55, r, r, r);
    soft.addColorStop(0, '#000'); soft.addColorStop(1, '#0000');
    p.globalCompositeOperation = 'destination-in'; p.fillStyle = soft; p.fillRect(0, 0, size, size);
    ctx.drawImage(patch, x - r, y - r);
}

/** The original picture with background removal and brush strokes applied. */
export function prepare(bmp, s, mask) {
    const cut = s.bgRemoved && mask, strokes = s.strokes ?? [];
    if (!cut && !strokes.length) return bmp;
    const key = JSON.stringify([!!cut, strokes]);
    if (cache.bmp === bmp && cache.key === key) return cache.out;
    const k = Math.min(1, 4096 / Math.max(bmp.width, bmp.height));
    const out = canvas(Math.round(bmp.width * k), Math.round(bmp.height * k)), ctx = out.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, out.width, out.height);
    if (cut) { ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(mask, 0, 0, out.width, out.height); ctx.globalCompositeOperation = 'source-over'; }
    const long = Math.max(out.width, out.height);
    for (const t of strokes) {
        const r = Math.max(2, (t.size / 200) * long), pts = t.pts.map(([x, y]) => [x * out.width, y * out.height]);
        if (t.mode === 'heal') { pts.forEach(([x, y]) => heal(ctx, x, y, r)); continue; }
        ctx.save();
        if (t.mode === 'erase') ctx.globalCompositeOperation = 'destination-out';
        ctx.strokeStyle = t.color; ctx.lineWidth = r * 2; ctx.lineCap = ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(...pts[0]); pts.forEach(p => ctx.lineTo(...p)); ctx.stroke();
        ctx.restore();
    }
    cache = { bmp, key, out };
    return out;
}

export function drawLayers(ctx, w, h, layers, images) {
    for (const l of layers ?? []) {
        const img = images?.[l.key]; if (!img) continue;
        const lw = (l.size / 100) * w, lh = (lw * img.height) / img.width;
        ctx.save(); ctx.translate(l.x * w, l.y * h); ctx.rotate(((l.angle ?? 0) * Math.PI) / 180);
        ctx.globalAlpha = l.opacity / 100; ctx.globalCompositeOperation = l.blend;
        ctx.drawImage(img, -lw / 2, -lh / 2, lw, lh); ctx.restore();
    }
}
