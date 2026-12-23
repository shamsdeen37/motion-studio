import { sample } from '../engine/animation';
import { uid } from './useProject';

const k = (t, v, ease) => (ease ? { t, v, ease } : { t, v });
// logical track names -> real track names per layer kind
const MAP = {
    image: { x: 'x', y: 'y', scale: 'scale', rot: 'rotation', opacity: 'opacity' },
    text: { x: 'mx', y: 'my', scale: 'scale', rot: 'rot', opacity: 'opacity' },
    sticker: { x: 'mx', y: 'my', scale: 'scale', rot: 'rotation', opacity: 'opacity' },
    shape: { x: 'mx', y: 'my', scale: 'scale', rot: 'rot', opacity: 'opacity' },
};

/** Motion presets: each returns keyframes (layer-relative seconds) per logical track. dur = layer length. */
export const MOTIONS = [
    { id: 'pop', name: 'Pop in', make: () => ({ scale: [k(0, 0), k(0.18, 1.18, 'easeOut'), k(0.32, 1, 'easeInOut')], opacity: [k(0, 0), k(0.08, 1)] }) },
    { id: 'slide-up', name: 'Slide up', make: (W, H) => ({ y: [k(0, H * 0.08), k(0.4, 0, 'easeOut')], opacity: [k(0, 0), k(0.25, 1)] }) },
    { id: 'slide-left', name: 'Slide from right', make: (W) => ({ x: [k(0, W * 0.12), k(0.4, 0, 'easeOut')], opacity: [k(0, 0), k(0.25, 1)] }) },
    { id: 'slide-right', name: 'Slide from left', make: (W) => ({ x: [k(0, -W * 0.12), k(0.4, 0, 'easeOut')], opacity: [k(0, 0), k(0.25, 1)] }) },
    { id: 'drop', name: 'Drop & bounce', make: (W, H) => ({ y: [k(0, -H * 0.14), k(0.55, 0, 'bounce')], opacity: [k(0, 0), k(0.1, 1)] }) },
    { id: 'fade-in', name: 'Fade in', make: () => ({ opacity: [k(0, 0), k(0.4, 1)] }) },
    { id: 'fade-out', name: 'Fade out', make: (W, H, d) => ({ opacity: [k(Math.max(0, d - 0.4), 1), k(d, 0)] }) },
    { id: 'punch', name: 'Punch zoom', make: () => ({ scale: [k(0, 1.3), k(0.35, 1, 'punch')] }) },
    { id: 'zoom-slow', name: 'Slow zoom in', make: (W, H, d) => ({ scale: [k(0, 1), k(d, 1.15, 'easeInOut')] }) },
    { id: 'wobble', name: 'Wobble', make: () => ({ rot: [k(0, -4), k(0.15, 4), k(0.3, -3), k(0.45, 2), k(0.6, 0, 'easeOut')] }) },
    { id: 'float', name: 'Float', make: (W, H, d) => ({ y: [k(0, 0), k(d / 2, -H * 0.015, 'easeInOut'), k(d, 0, 'easeInOut')] }) },
    { id: 'spin-in', name: 'Spin in', make: () => ({ rot: [k(0, -180), k(0.5, 0, 'easeOut')], scale: [k(0, 0), k(0.5, 1, 'easeOut')] }) },
    { id: 'heartbeat', name: 'Heartbeat', make: () => ({ scale: [k(0, 1), k(0.15, 1.15), k(0.3, 1), k(0.45, 1.12), k(0.6, 1)] }) },
    { id: 'zoom-in', name: 'Zoom in', make: () => ({ scale: [k(0, 0.2), k(0.4, 1, 'easeOut')], opacity: [k(0, 0), k(0.2, 1)] }) },
    { id: 'elastic', name: 'Elastic', make: () => ({ scale: [k(0, 0), k(0.2, 1.3, 'easeOut'), k(0.35, 0.85, 'easeInOut'), k(0.5, 1.08, 'easeInOut'), k(0.65, 1, 'easeInOut')] }) },
    { id: 'roll-in', name: 'Roll in', make: (W) => ({ x: [k(0, -W * 0.3), k(0.6, 0, 'easeOut')], rot: [k(0, -120), k(0.6, 0, 'easeOut')], opacity: [k(0, 0), k(0.2, 1)] }) },
    { id: 'flicker', name: 'Flicker', make: () => ({ opacity: [k(0, 0), k(0.08, 1), k(0.14, 0.2), k(0.22, 1), k(0.3, 0.4), k(0.4, 1)] }) },
    { id: 'shake-loop', name: 'Shake', make: (W, H, d) => ({ x: Array.from({ length: Math.floor(d / 0.08) + 1 }, (_, i) => k(i * 0.08, (i % 2 ? 1 : -1) * W * 0.004)) }) },
    { id: 'swing', name: 'Swing', make: (W, H, d) => ({ rot: Array.from({ length: Math.floor(d / 0.5) + 1 }, (_, i) => k(i * 0.5, i % 2 ? 6 : -6, 'easeInOut')) }) },
    { id: 'zoom-out', name: 'Zoom out', make: (W, H, d) => ({ scale: [k(Math.max(0, d - 0.4), 1), k(d, 0.2, 'easeIn')], opacity: [k(Math.max(0, d - 0.3), 1), k(d, 0)] }) },
    { id: 'fall-out', name: 'Fall away', make: (W, H, d) => ({ y: [k(Math.max(0, d - 0.5), 0), k(d, H * 0.2, 'easeIn')], opacity: [k(Math.max(0, d - 0.3), 1), k(d, 0)] }) },
    { id: 'rise', name: 'Rise from bottom', kinds: ['image'], make: (W, H) => ({ y: [k(0, H * 0.9), k(0.6, 0, 'easeOut')] }) },
    // shape-only presets (they animate the stretch tracks directly: grow from the layer's "Grows from" edge)
    { id: 'wipe-in', name: 'Wipe in (grow wide)', kinds: ['shape'], raw: true, make: () => ({ sx: [k(0, 0), k(0.5, 1, 'punch')] }) },
    { id: 'wipe-up', name: 'Wipe in (grow tall)', kinds: ['shape'], raw: true, make: () => ({ sy: [k(0, 0), k(0.5, 1, 'punch')] }) },
    { id: 'wipe-out', name: 'Wipe out', kinds: ['shape'], raw: true, make: (W, H, d) => ({ sx: [k(Math.max(0, d - 0.4), 1), k(d, 0, 'easeIn')] }) },
    { id: 'pulse', name: 'Pulse', kinds: ['shape'], make: (W, H, d) => ({ scale: [k(0, 1), k(d / 4, 1.12, 'easeInOut'), k(d / 2, 1, 'easeInOut'), k((3 * d) / 4, 1.12, 'easeInOut'), k(d, 1, 'easeInOut')] }) },
    // line-only presets (they animate head/tail directly)
    { id: 'line-draw', name: 'Draw on', kinds: ['line'], raw: true, make: () => ({ head: [k(0, 0), k(0.7, 1, 'easeOut')] }) },
    { id: 'line-sweep', name: 'Sweep through', kinds: ['line'], raw: true, make: (W, H, d) => ({ head: [k(0, 0), k(Math.min(0.8, d), 1, 'easeOut')], tail: [k(0, 0), k(Math.min(0.5, d), 0), k(d, 1, 'easeIn')] }) },
    { id: 'line-erase', name: 'Erase', kinds: ['line'], raw: true, make: (W, H, d) => ({ tail: [k(Math.max(0, d - 0.6), 0), k(d, 1, 'easeIn')] }) },
];

const RAW = { shape: ['sx', 'sy'], line: ['head', 'tail'] }; // tracks that "raw" presets write directly

/** Removes every motion track a preset can set, so the layer just sits still. */
export function clearMotion(layer, kind) {
    for (const real of [...Object.values(MAP[kind] ?? {}), ...(RAW[kind] ?? [])]) delete layer[real];
    delete layer.motionId;
}

/** Applies a motion preset to the layer. Only one animation is ever applied: whatever the layer had is cleared first. */
export function applyMotion(layer, kind, preset, W, H) {
    clearMotion(layer, kind);
    layer.motionId = preset.id;
    const dur = Math.max(0.1, layer.end - layer.start);
    const tracks = preset.make(W, H, dur);
    for (const [logical, keys] of Object.entries(tracks)) {
        const real = preset.raw ? logical : MAP[kind]?.[logical];
        if (real) layer[real] = keys;
    }
}
export const motionsFor = (kind) => MOTIONS.filter(m => (m.kinds ? m.kinds.includes(kind) : kind !== 'line'));

/** Single effects dropped at the playhead. */
export const EFFECT_PRESETS = [
    { name: 'White flash', fx: { type: 'flash', duration: 0.15, color: '#ffffff', intensity: 0.9 } },
    { name: 'Cream flash', fx: { type: 'flash', duration: 0.15, color: '#fff6e0', intensity: 0.9 } },
    { name: 'Red flash', fx: { type: 'flash', duration: 0.18, color: '#ff0000', intensity: 0.8 } },
    { name: 'Camera shake', fx: { type: 'shake', duration: 0.3, intensity: 1, cover: true } },
    { name: 'RGB split', fx: { type: 'rgb-split', duration: 0.25, intensity: 1 } },
    { name: 'Glitch burst', fx: { type: 'glitch', duration: 0.25, intensity: 1 } },
    { name: 'Whip tilt', fx: { type: 'whip', duration: 0.5, angle: 6 } },
    { name: 'CRT collapse', fx: { type: 'collapse', duration: 0.5, hold: true } },
    { name: 'Fade to black', fx: { type: 'fade', duration: 1, hold: true } },
    { name: 'Big text wall', fx: { type: 'textwall', duration: 0.8, text: 'WORD', size: 520, angle: -10, blur: 6, color: '#ffffff', weight: 900 } },
];

const text = (t, W, H, o) => ({ id: uid('text'), text: 'Text', start: t, end: t + 2, x: W / 2, y: H / 2, size: Math.round(H * 0.12), fill: '#ffffff', stroke: '#000000', strokeW: 8, weight: 900, ...o });

/** Mini templates: small multi-layer groups inserted at the playhead time t. */
export const MINIS = [
    { id: 'title-pop', name: 'Title pop', desc: 'Big outlined title that pops in with a flash', make: (t, W, H) => ({
        textLayers: [text(t, W, H, { text: 'TITLE', end: t + 2.2, scale: [k(0, 0), k(0.18, 1.18, 'easeOut'), k(0.32, 1, 'easeInOut')], opacity: [k(0, 0), k(0.08, 1), k(1.9, 1), k(2.2, 0)] })],
        effects: [{ type: 'flash', start: t, duration: 0.14, color: '#ffffff', intensity: 0.8 }] }) },
    { id: 'lyric-line', name: 'Lyric line', desc: 'Gold line slides up with a white duplicate and an underline sweep', make: (t, W, H) => ({
        textLayers: [
            text(t, W, H, { text: 'Lyric line', end: t + 2, y: H * 0.72, fill: ['#f8cd2c', '#d99a06'], stroke: '#6b4300', rotation: -4, my: [k(0, H * 0.06), k(0.4, 0, 'easeOut')], opacity: [k(0, 0), k(0.25, 1), k(1.7, 1), k(2, 0)] }),
            text(t + 0.15, W, H, { text: 'Lyric line', end: t + 2, y: H * 0.72 + H * 0.07, fill: '#ffffff', stroke: '#000000', strokeW: 0, rotation: -4, size: Math.round(H * 0.09), my: [k(0, H * 0.06), k(0.4, 0, 'easeOut')], opacity: [k(0, 0), k(0.25, 1), k(1.55, 1), k(1.85, 0)] })],
        lineLayers: [{ id: uid('line'), start: t, end: t + 2, path: [[0.1, 0.9], [0.5, 0.82], [0.9, 0.9]], width: 4, color: '#ffffff', head: [k(0, 0), k(0.7, 1, 'easeOut')], tail: [k(0, 0), k(1.2, 0), k(2, 1, 'easeIn')] }] }) },
    { id: 'cupid-heart', name: 'Heart + arrow', desc: 'Arrow slides in, heart pops, both float away', make: (t, W, H) => ({
        stickerLayers: [{ id: uid('heart'), kind: 'heart', start: t, end: t + 1.7, x: W * 0.8, y: H * 0.28, size: Math.round(H * 0.16), angle: 8,
            arrow: [k(0, 0), k(0.65, 1, 'easeOut')], heart: [k(0, 0), k(0.6, 0), k(0.85, 1.15, 'punch'), k(1, 1)], opacity: [k(0, 1), k(1.5, 1), k(1.7, 0)] }] }) },
    { id: 'beat-pack', name: 'Beat flash pack', desc: '4 flashes + shakes, one every 0.5 s', make: (t) => ({
        effects: [0, 1, 2, 3].flatMap(i => [{ type: 'flash', start: +(t + i * 0.5).toFixed(2), duration: 0.12, color: '#ffffff', intensity: 0.8 }, { type: 'shake', start: +(t + i * 0.5).toFixed(2), duration: 0.25, intensity: 0.8 }]) }) },
    { id: 'whoosh', name: 'Whoosh sweep', desc: 'Curved line sweeps across with a whip tilt', make: (t) => ({
        lineLayers: [{ id: uid('line'), start: t, end: t + 1.4, path: [[-0.05, 0.7], [0.45, 0.25], [1.05, 0.35]], width: 5, color: '#ffffff', head: [k(0, 0), k(0.6, 1, 'easeOut')], tail: [k(0, 0), k(0.3, 0), k(1.4, 1, 'easeIn')] }],
        effects: [{ type: 'whip', start: t, duration: 0.6, angle: -4 }] }) },
    { id: 'glitch-title', name: 'Glitch title', desc: 'Shaking title with RGB split and glitch', make: (t, W, H) => ({
        textLayers: [text(t, W, H, { text: 'GLITCH', end: t + 1.6, shake: true, reveal: 'chars', fill: '#ffffff', stroke: '#ff0044', strokeW: 6 })],
        effects: [{ type: 'rgb-split', start: t, duration: 0.3, intensity: 1 }, { type: 'glitch', start: t, duration: 0.3, intensity: 1 }, { type: 'glitch', start: +(t + 0.6).toFixed(2), duration: 0.2, intensity: 1 }] }) },
    // ---- motion graphics (shapes + text)
    { id: 'lower-third', name: 'Lower third', desc: 'Colour bar wipes in, name and title slide up, then wipe out', make: (t, W, H) => {
        const y = Math.round(H * 0.8), x0 = Math.round(W * 0.07), bw = Math.round(W * 0.62), e = t + 4;
        return {
            shapeLayers: [
                { id: uid('shape'), shape: 'rect', anchor: 'left', start: t, end: e, x: x0, y, w: bw, h: Math.round(H * 0.11), radius: 8, fill: ['#8B5CF6', '#EC4899'], fillDir: 'right', sx: [k(0, 0), k(0.55, 1, 'punch'), k(3.55, 1), k(4, 0, 'easeIn')] },
                { id: uid('shape'), shape: 'rect', anchor: 'left', start: t + 0.1, end: e, x: x0, y: y - Math.round(H * 0.065), w: Math.round(bw * 0.28), h: 6, fill: '#ffffff', sx: [k(0, 0), k(0.5, 1, 'punch'), k(3.4, 1), k(3.9, 0, 'easeIn')] }],
            textLayers: [
                text(t + 0.3, W, H, { text: 'YOUR NAME', end: e - 0.3, x: x0 + Math.round(bw / 2), y: y - Math.round(H * 0.012), size: Math.round(H * 0.045), strokeW: 0, rotation: 0, mx: [k(0, -60), k(0.4, 0, 'easeOut')], opacity: [k(0, 0), k(0.3, 1), k(3.1, 1), k(3.4, 0)] }),
                text(t + 0.45, W, H, { text: 'Title or tagline', end: e - 0.3, x: x0 + Math.round(bw / 2), y: y + Math.round(H * 0.03), size: Math.round(H * 0.026), weight: 500, strokeW: 0, mx: [k(0, -60), k(0.4, 0, 'easeOut')], opacity: [k(0, 0), k(0.3, 1), k(2.95, 1), k(3.25, 0)] })],
        };
    } },
    { id: 'title-card', name: 'Title card', desc: 'Full-screen colour panel wipes up, bold title and underline bar', make: (t, W, H) => ({
        shapeLayers: [
            { id: uid('shape'), shape: 'rect', anchor: 'bottom', start: t, end: t + 3, x: W / 2, y: H, w: W, h: H, fill: ['#1e1b4b', '#8B5CF6'], sy: [k(0, 0), k(0.5, 1, 'easeOut'), k(2.5, 1), k(3, 0, 'easeIn')] },
            { id: uid('shape'), shape: 'rect', start: t + 0.5, end: t + 2.7, x: W / 2, y: H / 2 + Math.round(H * 0.07), w: Math.round(W * 0.5), h: 10, radius: 5, fill: '#ffffff', sx: [k(0, 0), k(0.5, 1, 'punch'), k(1.6, 1), k(2.2, 0, 'easeIn')] }],
        textLayers: [text(t + 0.4, W, H, { text: 'BIG TITLE', end: t + 2.7, size: Math.round(H * 0.1), scale: [k(0, 0.6), k(0.4, 1, 'back')], opacity: [k(0, 0), k(0.2, 1), k(1.8, 1), k(2.3, 0)] })],
    }) },
    { id: 'ring-burst', name: 'Ring burst', desc: 'Three outline rings expand and fade, with a soft flash', make: (t, W, H) => ({
        shapeLayers: [0, 1, 2].map(i => ({ id: uid('shape'), shape: 'circle', start: +(t + i * 0.18).toFixed(2), end: +(t + i * 0.18 + 1.1).toFixed(2), x: W / 2, y: H / 2, w: Math.round(H * 0.3), h: Math.round(H * 0.3), fill: '', stroke: '#ffffff', strokeW: 10 - i * 2, scale: [k(0, 0.1), k(1.1, 3.2, 'easeOut')], opacity: [k(0, 1), k(1.1, 0, 'easeIn')] })),
        effects: [{ type: 'flash', start: t, duration: 0.12, color: '#ffffff', intensity: 0.5 }] }) },
    { id: 'star-pop', name: 'Star pop', desc: 'Five stars pop around the frame and spin away', make: (t, W, H) => ({
        shapeLayers: [[0.2, 0.25], [0.8, 0.2], [0.12, 0.6], [0.88, 0.55], [0.5, 0.12]].map(([px, py], i) => ({ id: uid('shape'), shape: 'star', start: +(t + i * 0.12).toFixed(2), end: +(t + i * 0.12 + 1.6).toFixed(2), x: Math.round(W * px), y: Math.round(H * py), w: Math.round(H * 0.07), h: Math.round(H * 0.07), fill: ['#fde68a', '#f59e0b'], rot: [k(0, -30), k(1.6, 120, 'easeOut')], scale: [k(0, 0), k(0.3, 1.2, 'easeOut'), k(0.5, 1, 'easeInOut'), k(1.6, 0, 'easeIn')] })) }) },
    { id: 'camera-punch', name: 'Camera punch zoom', desc: 'Quick zoom-in then settle (global camera)', make: () => ({ sceneKeys: { z: [[0.15, 1.25, 'easeOut'], [0.65, 1, 'easeInOut']] } }) },
];

/** Merge a mini-template bundle into the project draft. */
export function insertBundle(draft, b, t) {
    for (const key of ['textLayers', 'lineLayers', 'stickerLayers', 'shapeLayers', 'imageLayers', 'effects']) {
        if (!b[key]) continue;
        draft[key] = draft[key] ?? [];
        for (const l of b[key]) draft[key].push(l);
    }
    if (b.sceneKeys) {
        draft.scene = draft.scene ?? {};
        for (const [track, keys] of Object.entries(b.sceneKeys)) {
            const base = sample(draft.scene[track], t, track === 'z' ? 1 : 0);
            const cur = (draft.scene[track] ?? []).filter(x => x.t < t - 0.001 || x.t > t + 2);
            cur.push({ t: +t.toFixed(3), v: base });
            for (const [at, v, ease] of keys) cur.push({ t: +(t + at).toFixed(3), v, ease });
            draft.scene[track] = cur.sort((a, b2) => a.t - b2.t);
        }
    }
}

// ---- user presets (saved layers), stored in localStorage
const LS = 'motionstudio:presets';
export const loadUserPresets = () => { try { return JSON.parse(localStorage.getItem(LS) ?? '[]'); } catch { return []; } };
export const saveUserPresets = (list) => { try { localStorage.setItem(LS, JSON.stringify(list)); } catch { /* ignore */ } };
export function makeUserPreset(name, kind, layer) {
    const c = JSON.parse(JSON.stringify(layer));
    if (kind === 'effect') { c.start = 0; } else { c.end -= c.start; c.start = 0; }
    delete c.id;
    return { id: uid('preset'), name, kind, layer: c };
}
export function insertUserPreset(draft, preset, t, list) {
    const c = JSON.parse(JSON.stringify(preset.layer));
    c.id = uid(preset.kind);
    if (preset.kind === 'effect') c.start = t; else { const d = c.end; c.start = t; c.end = t + d; }
    draft[list] = draft[list] ?? [];
    draft[list].push(c);
}

// Extra animations: every direction combined with every style, coming in and going out
const DIRS = [['left', 'left', -1, 0], ['right', 'right', 1, 0], ['top', 'top', 0, -1], ['bottom', 'bottom', 0, 1]];
const MOVES = [['glide', 'Glide', 'easeOut', 0, 1], ['bounce', 'Bounce', 'bounce', 0, 1], ['twist', 'Twist', 'easeOut', 25, 1], ['zoom', 'Zoom', 'easeOut', 0, 0.4]];
for (const [d, dir, dx, dy] of DIRS) for (const [s, style, ease, rot, size] of MOVES) {
    MOTIONS.push({ id: `in-${s}-${d}`, name: `${style} from ${dir}`, make: (W, H) => ({ x: [k(0, dx * W * 0.3), k(0.55, 0, ease)], y: [k(0, dy * H * 0.3), k(0.55, 0, ease)],
        rot: [k(0, rot), k(0.55, 0, ease)], scale: [k(0, size), k(0.55, 1, ease)], opacity: [k(0, 0), k(0.2, 1)] }) });
    if (s !== 'bounce') MOTIONS.push({ id: `out-${s}-${d}`, name: `${style} to ${dir}`, make: (W, H, len) => { const a = Math.max(0, len - 0.5); return {
        x: [k(a, 0), k(len, dx * W * 0.3, 'easeIn')], y: [k(a, 0), k(len, dy * H * 0.3, 'easeIn')], rot: [k(a, 0), k(len, rot, 'easeIn')], scale: [k(a, 1), k(len, size, 'easeIn')], opacity: [k(a, 1), k(len, 0)] }; } });
}
