import { sample } from '../engine/animation';
import { upsertKey } from './tracks';

// Turns pointer drags on the preview into edits of a layer. All functions mutate `layer` (a draft inside
// commit()) and read the untouched copy `snap` taken when the drag started, so the result depends only
// on the total movement and never drifts.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r1 = (n) => Math.round(n * 10) / 10;
const r4 = (n) => +(+n).toFixed(4);

/** Keyframed track: move every key by `d` (or create a constant track). Keeps the animation, shifts the layer. */
const shiftTrack = (keys, d) => (keys?.length ? keys.map(k => ({ ...k, v: r4(k.v + d) })) : [{ t: 0, v: r4(d) }]);
const scaleTrack = (keys, r) => (keys?.length ? keys.map(k => ({ ...k, v: r4(clamp(k.v * r, 0.02, 30)) })) : [{ t: 0, v: r4(clamp(r, 0.02, 30)) }]);

export const normDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

const animated = (keys) => (keys?.length ?? 0) > 1;
/**
 * Writes a track after a drag. Auto-key (CapCut behaviour): if the track already has keyframes, the edit becomes a
 * key at the playhead (layer time `lt`) and the other keys stay put. Otherwise the whole track is shifted / scaled.
 */
function putAdd(layer, snap, key, d, { lt = 0, autoKey = false } = {}, def = 0) {
    const keys = snap[key];
    layer[key] = autoKey && animated(keys) ? upsertKey(keys, lt, sample(keys, lt, def) + d) : shiftTrack(keys, d);
}
function putMul(layer, snap, key, r, { lt = 0, autoKey = false } = {}) {
    const keys = snap[key];
    layer[key] = autoKey && animated(keys) ? upsertKey(keys, lt, clamp(sample(keys, lt, 1) * r, 0.02, 30)) : scaleTrack(keys, r);
}

/** opts = { lt, autoKey }: lt is the playhead time inside the layer. */
export function moveLayer(layer, kind, snap, dx, dy, W, H, opts = {}) {
    if (kind === 'text' || kind === 'sticker' || kind === 'shape') {
        if (opts.autoKey && (animated(snap.mx) || animated(snap.my))) { putAdd(layer, snap, 'mx', dx, opts); putAdd(layer, snap, 'my', dy, opts); } // follows its motion keys
        else { layer.x = r1((snap.x ?? W / 2) + dx); layer.y = r1((snap.y ?? H / 2) + dy); }
    }
    else if (kind === 'image') { putAdd(layer, snap, 'x', dx, opts); putAdd(layer, snap, 'y', dy, opts); }
    else if (kind === 'line') layer.path = snap.path.map(([x, y]) => [r4(x + dx / W), r4(y + dy / H)]);
}

/** r = ratio between the current and the starting pointer distance from the layer's centre. */
export function scaleLayer(layer, kind, snap, r, opts = {}) {
    if (kind === 'text') layer.size = Math.round(clamp((snap.size ?? 100) * r, 10, 700));
    else if (kind === 'sticker') layer.size = Math.round(clamp((snap.size ?? 150) * r, 20, 800));
    else if (kind === 'image') putMul(layer, snap, 'scale', r, opts);
    else if (kind === 'shape') { layer.w = Math.round(clamp((snap.w ?? 100) * r, 4, 4000)); layer.h = Math.round(clamp((snap.h ?? 100) * r, 4, 4000)); if (snap.radius) layer.radius = Math.round(snap.radius * r); }
}

export function rotateLayer(layer, kind, snap, dDeg, opts = {}) {
    if (kind === 'text' || kind === 'shape') { if (opts.autoKey && animated(snap.rot)) putAdd(layer, snap, 'rot', dDeg, opts); else layer.rotation = r1(normDeg((snap.rotation ?? 0) + dDeg)); }
    else if (kind === 'sticker') { if (opts.autoKey && animated(snap.rotation)) putAdd(layer, snap, 'rotation', dDeg, opts); else layer.angle = r1(normDeg((snap.angle ?? 0) + dDeg)); }
    else if (kind === 'image') putAdd(layer, snap, 'rotation', dDeg, opts);
}

// ---- camera drag (Stage). Unlike layers, a camera drag ALWAYS sets keyframes at the playhead `t` (absolute video time).
// If the track has no keys yet, a key holding the starting value is put at 0 first, so the camera glides from where it was to where you dragged it.
const camPut = (scene, snap, key, t, def, value) => {
    const keys = snap[key] ?? [];
    scene[key] = upsertKey(!keys.length && t > 0.01 ? [{ t: 0, v: r4(def) }] : keys, t, value);
};
export function camMove(scene, snap, t, dx, dy) { camPut(scene, snap, 'x', t, 0, sample(snap.x, t, 0) + dx); camPut(scene, snap, 'y', t, 0, sample(snap.y, t, 0) + dy); }
export const camZoom = (scene, snap, t, r) => camPut(scene, snap, 'z', t, 1, clamp(sample(snap.z, t, 1) * r, 0.2, 5));
export const camRotate = (scene, snap, t, dDeg) => camPut(scene, snap, 'r', t, 0, clamp(sample(snap.r, t, 0) + dDeg, -360, 360));

export function movePoint(layer, idx, x, y, W, H) { if (layer.path?.[idx]) layer.path[idx] = [r4(x / W), r4(y / H)]; }

/** Magnetic snapping of a moving box (given as its bounding box + offset) to the canvas edges and centre lines. */
export function snapMove(bb, dx, dy, W, H, th) {
    const pick = (cands, targets) => { let best = null; for (const c of cands) for (const t of targets) { const d = t - c; if (Math.abs(d) <= th && (best == null || Math.abs(d) < Math.abs(best.d))) best = { d, at: t }; } return best; };
    const sx = pick([bb.x0 + dx, (bb.x0 + bb.x1) / 2 + dx, bb.x1 + dx], [0, W / 2, W]);
    const sy = pick([bb.y0 + dy, (bb.y0 + bb.y1) / 2 + dy, bb.y1 + dy], [0, H / 2, H]);
    return { dx: dx + (sx?.d ?? 0), dy: dy + (sy?.d ?? 0), guideX: sx?.at ?? null, guideY: sy?.at ?? null };
}

/** Rotation snapping: Shift = 15° steps, otherwise stick to multiples of 45° when within 3°. Returns the delta to apply. */
export function snapRotation(current, delta, shift) {
    const total = current + delta, step = shift ? 15 : 45, near = Math.round(total / step) * step;
    return shift || Math.abs(total - near) <= 3 ? near - current : delta;
}
