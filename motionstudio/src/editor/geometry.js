import { pathPoint } from '../engine/path';
import { evaluate, zOf } from '../engine/animation';

// ---- 2D affine matrices [a, b, c, d, e, f] (same convention as canvas setTransform)
export const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const T = (x, y) => [1, 0, 0, 1, x, y];
export const R = (deg) => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [c, s, -s, c, 0, 0]; };
export const S = (x, y = x) => [x, 0, 0, y, 0, 0];
export const K = (skew) => [1, 0, skew, 1, 0, 0];
export const pt = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export function inv(m) {
    const det = m[0] * m[3] - m[1] * m[2];
    if (Math.abs(det) < 1e-9) return null;
    return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
}
export const aabb = (pts) => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; };
const FALLBACK_FONT = 'Impact, Arial Black, sans-serif'; // keep in sync with engine/renderer.js

function rectFrame(kind, i, M, lx, ly, lw, lh, extra = {}) {
    const corners = [[lx, ly], [lx + lw, ly], [lx + lw, ly + lh], [lx, ly + lh]].map(p => pt(M, p));
    const im = inv(M);
    return {
        kind, i, corners, outline: corners, center: pt(M, [lx + lw / 2, ly + lh / 2]), rotation: (Math.atan2(M[1], M[0]) * 180) / Math.PI, handles: 'box',
        hit: (p) => { if (!im) return false; const [x, y] = pt(im, p); return x >= lx && x <= lx + lw && y >= ly && y <= ly + lh; },
        ...extra,
    };
}

/** The camera's reference frame at `time`: the dotted outline of the original (un-moved) picture as the camera currently shows it, in template pixels.
 *  null when the camera is not moving the whole screen or is at rest. Used by the Stage to draw the camera border. */
export function cameraFrame(tpl, time) {
    const { width: W, height: H } = tpl, sc = evaluate(tpl, time).scene;
    if (!sc.all) return null;
    const m = mul(mul(mul(T(W / 2 + sc.x, H / 2 + sc.y), R(sc.r)), S(sc.z)), T(-W / 2, -H / 2));
    const corners = [[0, 0], [W, 0], [W, H], [0, H]].map(p => pt(m, p));
    const rest = sc.z === 1 && !sc.x && !sc.y && !sc.r;
    return { corners, center: pt(m, [W / 2, H / 2]), rest, z: sc.z, x: sc.x, y: sc.y, r: sc.r };
}

/**
 * Where every visible layer is on the canvas at `time`, in template pixels, in draw order (back -> front).
 * Mirrors engine/renderer.js so the selection frame sits exactly on what is drawn.
 * `measure(font, text)` returns text width (canvas measureText); `sources[slot]` are the decoded photos.
 */
export function computeFrames(tpl, sources, time, measure) {
    const { width: W, height: H } = tpl;
    const st = evaluate(tpl, time), frames = [];
    const sc = st.scene, py = sc.all ? H / 2 : H; // same pivot as applyScene() in engine/renderer.js
    const sceneM = mul(mul(mul(T(W / 2 + sc.x, py + sc.y), R(sc.r)), S(sc.z)), T(-W / 2, -py));
    const sceneInv = inv(sceneM);
    const camOn = (L, kind) => sc.all || (kind === 'image' && !!L.scene); // does the camera move this layer?
    const wrap = (m) => (sc.all ? mul(sceneM, m) : m);

    const textFrame = (t) => {
        const L = t.layer, size = L.size ?? 100, sw = L.strokeW ?? size / 14;
        const family = L.font ? `${L.font}, ${FALLBACK_FONT}` : FALLBACK_FONT;
        const w = measure(`${L.weight ?? 900} ${size}px ${family}`, L.text ?? '') + sw + 24, h = size * 1.2 + sw;
        let m = mul(T((L.x ?? W / 2) + t.dx + t.tx, (L.y ?? H / 2) + t.dy + t.ty), R((L.rotation ?? 0) + t.rot));
        if (L.skew) m = mul(m, K(L.skew));
        if (t.scale !== 1) m = mul(m, S(t.scale));
        return rectFrame('text', tpl.textLayers.indexOf(L), wrap(m), -w / 2, -h / 2, w, h);
    };

    const shapeFrame = (s) => {
        const L = s.layer, w = L.w ?? 100, h = L.h ?? 100, sx = s.scale * s.sx, sy = s.scale * s.sy;
        if (Math.abs(sx) < 0.01 || Math.abs(sy) < 0.01) return null; // collapsed to nothing: not selectable
        const ox = L.anchor === 'left' ? 0 : L.anchor === 'right' ? -w : -w / 2, oy = L.anchor === 'top' ? 0 : L.anchor === 'bottom' ? -h : -h / 2;
        const m = mul(mul(T((L.x ?? W / 2) + s.x, (L.y ?? H / 2) + s.y), R((L.rotation ?? 0) + s.rot)), S(sx, sy));
        return rectFrame('shape', tpl.shapeLayers.indexOf(L), wrap(m), ox, oy, w, h);
    };
    const put = (kind, rank, layer, f) => {
        f.z = zOf(layer, kind); f.rank = rank;
        if (camOn(layer, kind) && sceneInv) { // lets the Stage turn a screen-space drag into the layer's own space (camera zoom + rotation)
            f.sceneDelta = (dx, dy) => [sceneInv[0] * dx + sceneInv[2] * dy, sceneInv[1] * dx + sceneInv[3] * dy];
            f.fromScreen = (p) => pt(sceneInv, p);
        }
        frames.push(f);
    }; // sorted back -> front at the end, same rule as the renderer

    for (const im of st.images) {
        const L = im.layer, src = L.vid ? sources.video?.(L, time) : sources[L.slot] ?? (L.fallback != null ? sources[L.fallback] : null);
        if (!src) continue;
        const w = src.videoWidth || src.width, h = src.videoHeight || src.height, bx = im.bx * W, by = im.by * H, bw = im.bw * W, bh = im.bh * H;
        if (bw < 1 || bh < 1) continue;
        const fit = L.fit === 'contain' ? Math.min : Math.max;
        const fill = (L.fit === 'height' ? bh / h : fit(bw / w, bh / h)) * im.scale;
        const cy = L.anchor === 'bottom' ? by + bh - (h * fill) / 2 : by + bh / 2;
        const local = mul(T(bx + bw / 2 + im.x, cy + im.y), R(im.rotation));
        const on = camOn(L, 'image'), M = on ? mul(sceneM, local) : local, dw = w * fill, dh = h * fill;
        const sInv = on ? sceneInv : null, imv = inv(M);
        const f = rectFrame('image', tpl.imageLayers.indexOf(L), M, -dw / 2, -dh / 2, dw, dh, {
            sceneZ: on ? sc.z : 1,
            hit: (p) => {
                if (!imv) return false;
                const [lx, ly] = pt(imv, p);
                if (Math.abs(lx) > dw / 2 || Math.abs(ly) > dh / 2) return false;
                if (L.noclip || (on && !sInv)) return true;
                const [x, y] = sInv ? pt(sInv, p) : p; // photos are clipped to their box
                return x >= bx && x <= bx + bw && y >= by && y <= by + bh;
            },
        });
        // Display outline: an un-rotated photo is usually bigger than the canvas, so draw its *visible* part
        // (otherwise the handles would sit off-screen). Moving/scaling still works from the true centre.
        const rot = (((im.rotation + (on ? sc.r : 0)) % 180) + 180) % 180;
        if (rot < 0.01 || rot > 179.99) {
            let { x0, y0, x1, y1 } = aabb(f.corners);
            const lim = [{ x0: 0, y0: 0, x1: W, y1: H }];
            if (!L.noclip) lim.push(aabb([[bx, by], [bx + bw, by + bh]].map(q => (on ? pt(sceneM, q) : q))));
            for (const l of lim) { x0 = Math.max(x0, l.x0); y0 = Math.max(y0, l.y0); x1 = Math.min(x1, l.x1); y1 = Math.min(y1, l.y1); }
            if (x1 - x0 < 4 || y1 - y0 < 4) continue; // nothing of it is on screen
            f.outline = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
        }
        put('image', 0, L, f);
    }

    for (const ln of st.lines) {
        const L = ln.layer, pts = L.path.map(([x, y]) => [x * W, y * H]), tp = (p) => (sc.all ? pt(sceneM, p) : p); // tp = to screen
        const a = Math.min(ln.head, ln.tail), b = Math.max(ln.head, ln.tail);
        if (b - a < 0.002 || pts.length < 2) continue;
        const m = 24 * Math.max(1, pts.length - 2);
        const poly = Array.from({ length: m + 1 }, (_, k) => tp(pathPoint(pts, a + ((b - a) * k) / m)));
        const spts = pts.map(tp), bb = aabb(spts), pad = ((L.width ?? 3) + 8) * (sc.all ? sc.z : 1);
        const corners = [[bb.x0 - pad, bb.y0 - pad], [bb.x1 + pad, bb.y0 - pad], [bb.x1 + pad, bb.y1 + pad], [bb.x0 - pad, bb.y1 + pad]];
        put('line', 1, L, {
            kind: 'line', i: tpl.lineLayers.indexOf(L), corners, outline: corners, center: [(bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2], rotation: 0, handles: 'points', points: spts,
            hit: (p, tol = 12) => { const r = Math.max(((L.width ?? 3) / 2) * (sc.all ? sc.z : 1), tol); for (let k = 0; k < poly.length - 1; k++) if (distSeg(p, poly[k], poly[k + 1]) <= r) return true; return false; },
        });
    }

    for (const s of st.stickers) {
        const L = s.layer;
        if (L.kind === 'image') { const w = L.size ?? 300, h = w * (L.aspect ?? 1), m = mul(mul(T(L.x + s.x, L.y + s.y), R((L.angle ?? 0) + s.rotation)), S(s.scale)); put('sticker', 2, L, rectFrame('sticker', tpl.stickerLayers.indexOf(L), wrap(m), -w / 2, -h / 2, w, h)); continue; }
        if (L.kind === 'emoji') { const w = L.size ?? 200, m = mul(mul(T(L.x + s.x, L.y + s.y), R((L.angle ?? 0) + s.rotation)), S(s.scale)); put('sticker', 2, L, rectFrame('sticker', tpl.stickerLayers.indexOf(L), wrap(m), -w / 2, -w / 2, w, w)); continue; }
        if (L.kind !== 'heart' || s.heart * s.scale < 0.02) continue;
        const u = ((L.size ?? 150) / 100) * Math.max(s.heart, 0.35);
        const m = mul(mul(T(L.x + s.x, L.y + s.y), R((L.angle ?? 0) + s.rotation)), S(s.scale));
        put('sticker', 2, L, rectFrame('sticker', tpl.stickerLayers.indexOf(L), wrap(m), -75 * u, -70 * u, 150 * u, 108 * u));
    }

    for (const s of st.shapes) { const f = shapeFrame(s); if (f) put('shape', 3, s.layer, f); }
    for (const t of st.texts) put('text', 4, t.layer, textFrame(t));
    return frames.map((f, n) => [f, n]).sort(([a, i], [b, j]) => a.z - b.z || a.rank - b.rank || i - j).map(([f]) => f);
}

function distSeg(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/**
 * Which frame is under point p? The selected layer wins if the point is on it (so a drag never grabs
 * something underneath); otherwise the front-most layer wins. `tol` is the click tolerance in template px.
 */
export function pickFrame(frames, p, tol = 8, sel = null) {
    const same = (f) => sel && f.kind === sel.kind && f.i === sel.i;
    const cur = frames.find(same);
    if (cur && cur.hit(p, tol)) return cur;
    for (let k = frames.length - 1; k >= 0; k--) if (frames[k].hit(p, tol)) return frames[k];
    return null;
}
