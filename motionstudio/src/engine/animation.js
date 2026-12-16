const ease = {
    linear: t => t,
    easeIn: t => t * t,
    easeOut: t => 1 - (1 - t) * (1 - t),
    easeInOut: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    punch: t => 1 - Math.pow(1 - t, 4),
    // extra curves for the keyframe editor
    hold: () => 0,
    back: t => { const c = 1.70158; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    bounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
    elastic: t => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin(((t * 10 - 0.75) * (2 * Math.PI)) / 3) + 1),
};
export const EASES = Object.keys(ease);
/** How an effect's strength moves over its life (p = 0..1). 'decay' is the original behaviour and the default. */
const envelopes = {
    decay: p => 1 - p,
    attack: p => p,
    pulse: p => Math.sin(Math.PI * p),
    bell: p => Math.pow(Math.sin(Math.PI * p), 2),
    hold: p => Math.min(1, p * 8, (1 - p) * 8),
    flat: () => 1,
};
export const CURVES = Object.keys(envelopes);
export const envelope = (name, p) => (envelopes[name] ?? envelopes.decay)(p);
/** Default stacking (z) per layer kind. Higher = in front. Reproduces the old fixed order, so existing templates look identical.
 *  z >= OVERLAY_Z is drawn on top of effects, vignette and grain (this is where text lived before). A layer's own `z` always wins. */
export const OVERLAY_Z = 100;
export const DEFAULT_Z = { image: 0, line: 10, sticker: 20, shape: 30, text: OVERLAY_Z };
export function zOf(layer, kind) {
    if (Number.isFinite(layer.z)) return layer.z;
    if (layer.behind) return kind === 'shape' ? -20 : kind === 'text' ? -10 : DEFAULT_Z[kind]; // legacy "behind" flag
    return DEFAULT_Z[kind];
}
export function sample(track, t, fallback) {
    if (!track || track.length === 0)
        return fallback;
    if (t <= track[0].t)
        return track[0].v;
    const last = track[track.length - 1];
    if (t >= last.t)
        return last.v;
    for (let i = 0; i < track.length - 1; i++) {
        const a = track[i], b = track[i + 1];
        if (t >= a.t && t <= b.t) {
            const p = (t - a.t) / (b.t - a.t || 1);
            return a.v + (b.v - a.v) * ease[b.ease ?? 'linear'](p);
        }
    }
    return fallback;
}
// Deterministic hash noise: same (seed, n) always yields the same value in [-1,1].
export function noise(seed, n) {
    const s = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453;
    return (s - Math.floor(s)) * 2 - 1;
}
/** Old behaviour (camera moves only image layers flagged `scene: true`, pivot at the bottom centre) is used when the template asks for it (scene.target 'layers'),
 *  or when it has no target but already has flagged layers AND an existing zoom / pan animation. A template whose camera is still empty (`"scene": {}`) gets the whole-screen camera. */
export const cameraLegacy = (tpl) => {
    const sc = tpl.scene ?? {};
    return sc.target === 'layers' || (sc.target == null && ['z', 'x', 'y'].some(k => sc[k]?.length) && (tpl.imageLayers ?? []).some(l => l.scene));
};
/** Pure function of (template, time). Rendering the same time twice yields the same state. */
export function evaluate(tpl, time) {
    const images = tpl.imageLayers
        .filter(l => !l.hidden && time >= l.start && time < l.end)
        .map(layer => {
        const lt = time - layer.start;
        return {
            layer, x: sample(layer.x, lt, 0), y: sample(layer.y, lt, 0),
            scale: sample(layer.scale, lt, 1), rotation: sample(layer.rotation, lt, 0),
            opacity: sample(layer.opacity, lt, 1),
            bx: sample(layer.bx, lt, 0), by: sample(layer.by, lt, 0), bw: sample(layer.bw, lt, 1), bh: sample(layer.bh, lt, 1),
            blur: sample(layer.blur, lt, 0), echo: sample(layer.echo, lt, 0),
        };
    });
    const texts = tpl.textLayers
        .filter(l => !l.hidden && time >= l.start && time < l.end)
        .map(layer => {
        const progress = (time - layer.start) / (layer.end - layer.start);
        const f = Math.floor(time * tpl.fps);
        const lt = time - layer.start;
        return {
            layer, progress, dx: layer.shake ? noise(f, 1) * 8 : 0, dy: layer.shake ? noise(f, 2) * 8 : 0,
            // optional keyframe tracks (all default to "no change" so older templates render identically)
            tx: sample(layer.mx, lt, 0), ty: sample(layer.my, lt, 0), scale: sample(layer.scale, lt, 1),
            rot: sample(layer.rot, lt, 0), opacity: sample(layer.opacity, lt, 1),
        };
    });
    const lines = (tpl.lineLayers ?? [])
        .filter(l => !l.hidden && time >= l.start && time < l.end)
        .map(layer => {
        const lt = time - layer.start;
        return { layer, head: sample(layer.head, lt, 1), tail: sample(layer.tail, lt, 0), opacity: sample(layer.opacity, lt, 1) };
    });
    const stickers = (tpl.stickerLayers ?? [])
        .filter(l => !l.hidden && time >= l.start && time < l.end)
        .map(layer => {
        const lt = time - layer.start;
        return {
            layer, x: sample(layer.mx, lt, 0), y: sample(layer.my, lt, 0), scale: sample(layer.scale, lt, 1),
            rotation: sample(layer.rotation, lt, 0), opacity: sample(layer.opacity, lt, 1), arrow: sample(layer.arrow, lt, 1), heart: sample(layer.heart, lt, 1),
        };
    });
    const shapes = (tpl.shapeLayers ?? [])
        .filter(l => !l.hidden && time >= l.start && time < l.end)
        .map(layer => {
        const lt = time - layer.start;
        return {
            layer, x: sample(layer.mx, lt, 0), y: sample(layer.my, lt, 0), scale: sample(layer.scale, lt, 1),
            sx: sample(layer.sx, lt, 1), sy: sample(layer.sy, lt, 1), rot: sample(layer.rot, lt, 0), opacity: sample(layer.opacity, lt, 1),
        };
    });
    const effects = [];
    let camera = { dx: 0, dy: 0, rot: 0, sy: 1, sx: 1, zoom: 1 };
    for (const effect of tpl.effects) {
        if (effect.hidden)
            continue;
        const starts = effect.trigger === 'beat' ? tpl.beats : [effect.start ?? 0];
        for (const s of starts) {
            // hold: true = the effect stays at its END state until the photo that was on screen when it began ends (a fade-out stays dark, a dolly stays zoomed)
            // instead of snapping back the moment it finishes. Only for effects that ask for it, so existing templates look exactly as before.
            const end = effect.hold && effect.trigger !== 'beat' ? Math.min(tpl.duration, Math.max(s + effect.duration, ...tpl.imageLayers.filter(l => !l.hidden && l.start <= s + 1e-6 && l.end > s).map(l => l.end))) : s + effect.duration;
            if (time >= s && time < end) {
                const progress = Math.min(1, (time - s) / effect.duration);
                const intensity = (effect.intensity ?? 1) * envelope(effect.curve, progress);
                effects.push({ effect, progress, intensity });
                if (effect.type === 'shake') {
                    const f = Math.floor(time * tpl.fps);
                    const amt = effect.amount ?? 30; // max pixels at intensity 1
                    camera = { ...camera, dx: camera.dx + noise(f, 3) * amt * intensity, dy: camera.dy + noise(f, 4) * amt * intensity, rot: camera.rot + noise(f, 5) * (effect.rotate ?? 0) * intensity, mv: camera.mv || effect.cover === true, cover: camera.cover || (effect.cover === true && !!effect.rotate) }; // cover: true = zoom in just enough that the shake never shows black edges
                }
                // zoom: punch-in / pull-out of the whole frame (negative amount = pull out)
                if (effect.type === 'zoom')
                    camera = { ...camera, zoom: camera.zoom * Math.max(0.05, 1 + (effect.amount ?? 0.15) * intensity) };
                // whip: the whole frame tilts and settles back (leaves black wedges at the corners)
                if (effect.type === 'whip')
                    camera = { ...camera, rot: camera.rot + (effect.angle ?? 7) * intensity, dy: camera.dy + (effect.dy ?? 0) * intensity, cover: effect.cover !== false }; // cover (default on): zoom in just enough that the tilt never shows black wedges
                // collapse: frame squashes to a thin horizontal line (CRT switch-off)
                // --- camera effects added for the big effects pack. `cover` (default on) zooms in just enough that rotated frames never show black corners.
                if (effect.type === 'spin') { const e = ease.easeInOut(progress); camera = { ...camera, rot: camera.rot + 360 * (effect.turns ?? 1) * (effect.direction === 'ccw' ? -1 : 1) * e, cover: effect.cover !== false }; }
                if (effect.type === 'swing') camera = { ...camera, rot: camera.rot + (effect.angle ?? 6) * Math.sin(Math.PI * 2 * (effect.cycles ?? 2) * progress) * intensity, cover: effect.cover !== false };
                if (effect.type === 'bounce') camera = { ...camera, dy: camera.dy - (effect.amount ?? 0.06) * tpl.height * Math.abs(Math.sin(Math.PI * (effect.cycles ?? 2) * progress)) * intensity, mv: camera.mv || effect.cover === true };
                if (effect.type === 'heartbeat') { const b = progress < 0.2 ? Math.sin(Math.PI * progress / 0.2) : progress >= 0.3 && progress < 0.5 ? 0.7 * Math.sin(Math.PI * (progress - 0.3) / 0.2) : 0; camera = { ...camera, zoom: camera.zoom * (1 + (effect.amount ?? 0.12) * b * (effect.intensity ?? 1)) }; }
                if (effect.type === 'drift') camera = { ...camera, zoom: camera.zoom * (1 + (effect.amount ?? 0.12) * progress * (effect.intensity ?? 1)), dx: camera.dx + (effect.pan ?? 0) * tpl.width * (progress - 0.5) * (effect.intensity ?? 1) };
                if (effect.type === 'flip') { const c = Math.cos(Math.PI * 2 * progress), v = Math.abs(c) < 0.012 ? 0.012 : c; camera = effect.direction === 'v' ? { ...camera, sy: camera.sy * v } : { ...camera, sx: camera.sx * v }; }
                if (effect.type === 'collapse') {
                    const k = Math.max(0.012, 1 - Math.pow(progress, 1.5));
                    camera = effect.direction === 'h' ? { ...camera, sx: k } : { ...camera, sy: k };
                }
            }
        }
    }
    if (camera.mv) camera = { ...camera, zoom: camera.zoom * (1 + 2 * Math.max(Math.abs(camera.dx) / tpl.width, Math.abs(camera.dy) / tpl.height)) }; // enough zoom that the move never shows the edge
    if (camera.cover && camera.rot) { // zoom so a tilted frame still covers the screen
        const th = (((Math.abs(camera.rot) % 180) + 180) % 180), a = ((th > 90 ? 180 - th : th) * Math.PI) / 180, r = Math.max(tpl.width / tpl.height, tpl.height / tpl.width);
        camera = { ...camera, zoom: camera.zoom * (Math.cos(a) + Math.sin(a) * r) };
    }
    // shared scene camera for layers flagged `scene: true` (zoom + pan about the bottom centre)
    // target 'all' (default) = the whole picture; 'layers' = only image layers flagged `scene: true`, pivoting at the bottom centre (the old behaviour).
    // Templates that already have flagged layers and no explicit target keep the old behaviour.
    const sc = tpl.scene ?? {}, legacy = cameraLegacy(tpl);
    const sr = sample(sc.r, time, 0);
    let sz = sample(sc.z, time, 1);
    if (sc.cover && sr) { const th = ((Math.abs(sr) % 180) + 180) % 180, a = ((th > 90 ? 180 - th : th) * Math.PI) / 180, r = Math.max(tpl.width / tpl.height, tpl.height / tpl.width); sz *= Math.cos(a) + Math.sin(a) * r; } // fill the screen: no black corners when rotated
    const scene = { z: sz, x: sample(sc.x, time, 0), y: sample(sc.y, time, 0), r: sr, all: !legacy };
    return { time, images, texts, lines, stickers, shapes, effects, camera, scene };
}
