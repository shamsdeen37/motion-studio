import { canSplit, splitLayer } from '../editor/ops';
// Video clips are photo-track layers with { vid, vidDur, offset, volume }, so trims, transitions and filters work on them.
/** Speed curves: relative speed at evenly spaced points. They are normalised, so a curve never changes the clip's length. */
export const CURVES = { montage: ['Montage', [1, 1.8, 0.4, 1.8, 1]], hero: ['Hero', [1.6, 1.6, 0.3, 1.6, 1.6]], bullet: ['Bullet', [2, 0.3, 0.3, 0.3, 2]], jump: ['Jump cut', [0.6, 0.6, 2.4, 0.6, 0.6]], in: ['Speed up', [0.3, 0.6, 1, 1.5, 2]], out: ['Slow down', [2, 1.5, 1, 0.6, 0.3]] };
const clamp01 = (n) => Math.min(1, Math.max(0, n));
const area = (pts, p) => { let sum = 0; const n = pts.length - 1; for (let i = 0; i < n; i++) { const u = Math.min(1, Math.max(0, p * n - i)); sum += (pts[i] * u + ((pts[i + 1] - pts[i]) * u * u) / 2) / n; } return sum; };
/** Playback rate at timeline time t. */
export function speedAt(l, t) {
    const base = l.speed ?? 1, pts = CURVES[l.curve]?.[1];
    if (!pts) return base;
    const x = clamp01((t - l.start) / (l.end - l.start)) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(x));
    return (base * (pts[i] + (pts[i + 1] - pts[i]) * (x - i))) / area(pts, 1);
}
const played = (l, t) => {
    const pts = CURVES[l.curve]?.[1], len = l.end - l.start;
    return (pts ? (area(pts, clamp01((t - l.start) / len)) / area(pts, 1)) * len : t - l.start) * (l.speed ?? 1);
};

/** Position inside the video file at timeline time t (holds the first / last frame outside the file). */
export const sourceTime = (l, t) => Math.min(Math.max(0, (l.vidDur ?? 0) - 0.05), Math.max(0, (l.offset ?? 0) + played(l, t)));

const r3 = (n) => +n.toFixed(3);
const shiftFrom = (d, from, by, skip) => { for (const l of d.imageLayers) if (l !== skip && l.start >= from - 0.001) { l.start = r3(l.start + by); l.end = r3(l.end + by); } };

/** 0.1-10. The same part of the video plays; the clip gets shorter or longer and later clips move with it. */
export function setVideoSpeed(d, i, speed) {
    const l = d.imageLayers[i], s = Math.min(10, Math.max(0.1, speed)), oldEnd = l.end;
    const end = r3(l.start + ((l.end - l.start) * (l.speed ?? 1)) / s);
    shiftFrom(d, oldEnd, end - oldEnd, l);
    l.end = end; l.speed = +s.toFixed(2);
    d.duration = r3(Math.max(d.duration, ...d.imageLayers.map(x => x.end)));
}

/** Splits the clip at time t and holds that frame between the two halves (like InShot). Returns the still's index, or -1. */
export function freezeAt(d, i, t, length = 2) {
    const list = d.imageLayers, a = list[i];
    if (!a || !canSplit(a, t)) return -1;
    const at = Math.max(0.001, sourceTime(a, t)), row = a.row ?? 0;
    const j = splitLayer(d, 'image', i, t), rest = list[j];
    const still = { ...JSON.parse(JSON.stringify(rest)), id: `${rest.id}_still`, end: r3(t + length), offset: r3(at), speed: 0, volume: 0, freeze: true };
    for (const k of ['x', 'y', 'scale', 'rotation', 'opacity', 'blur']) if (Array.isArray(still[k])) still[k] = [{ t: 0, v: still[k][0].v }]; // a still does not replay the animation
    for (const k of ['txIn', 'txOut', 'txInBak', 'txOutBak', 'motionId']) delete still[k];
    // only this track moves along: freezing an overlay must not push the main video
    for (const l of list) if ((l.row ?? 0) === row && l.start >= t - 0.001) { l.start = r3(l.start + length); l.end = r3(l.end + length); }
    list.splice(j, 0, still);
    d.duration = r3(Math.max(d.duration + (row ? 0 : length), ...list.map(l => l.end)));
    return j;
}

/** New video layer at time `at`. The video is made longer when the clip needs the room. Returns its index. */
export function addVideoLayer(d, { src, duration, name }, at, id) {
    const start = +Math.max(0, at).toFixed(3), end = +(start + duration).toFixed(3);
    d.imageLayers.push({ id, vid: src, vidDur: +duration.toFixed(3), name, slot: 0, offset: 0, volume: 1, fit: 'cover', start, end });
    d.duration = Math.max(d.duration, end);
    return d.imageLayers.length - 1;
}
