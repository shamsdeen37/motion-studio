/** Clips drawing to the layer's mask, placed inside the clip's box. mask: { shape, size, x, y, invert } */
export const MASKS = ['circle', 'square', 'rounded', 'heart', 'star', 'band', 'diamond', 'split'];

export function maskClip(g, m, bx, by, bw, bh) {
    if (!m?.shape) return;
    const r = (Math.min(bw, bh) / 2) * (m.size ?? 0.8), cx = bx + bw * (0.5 + (m.x ?? 0)), cy = by + bh * (0.5 + (m.y ?? 0));
    g.beginPath();
    if (m.invert) g.rect(bx, by, bw, bh);
    // stretch and rotate only the shape: path points keep the transform they were added with
    const before = g.getTransform();
    g.translate(cx, cy); g.rotate(((m.rot ?? 0) * Math.PI) / 180); g.scale(m.w ?? 1, m.h ?? 1); g.translate(-cx, -cy);
    if (m.shape === 'circle') { g.moveTo(cx + r, cy); g.arc(cx, cy, r, 0, Math.PI * 2); }
    else if (m.shape === 'square') g.rect(cx - r, cy - r, r * 2, r * 2);
    else if (m.shape === 'band') g.rect(bx, cy - r / 2, bw, r);
    else if (m.shape === 'rounded') {
        const k = r * (m.round ?? 0.3);
        g.moveTo(cx - r + k, cy - r);
        g.arcTo(cx + r, cy - r, cx + r, cy + r, k); g.arcTo(cx + r, cy + r, cx - r, cy + r, k);
        g.arcTo(cx - r, cy + r, cx - r, cy - r, k); g.arcTo(cx - r, cy - r, cx + r, cy - r, k);
    } else if (m.shape === 'heart') {
        g.moveTo(cx, cy + r);
        g.bezierCurveTo(cx - r * 1.6, cy, cx - r * 0.9, cy - r * 1.2, cx, cy - r * 0.45);
        g.bezierCurveTo(cx + r * 0.9, cy - r * 1.2, cx + r * 1.6, cy, cx, cy + r);
    } else if (m.shape === 'diamond') {
        g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy);
    } else if (m.shape === 'split') g.rect(cx - (bw + bh) * 2, cy, (bw + bh) * 4, (bw + bh) * 2);
    else for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? r * 0.45 : r;
        g[i ? 'lineTo' : 'moveTo'](cx + d * Math.cos(a), cy + d * Math.sin(a));
    }
    g.closePath();
    g.setTransform(before);
    g.clip(m.invert ? 'evenodd' : 'nonzero');
}
