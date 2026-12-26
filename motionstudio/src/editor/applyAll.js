// "Apply to all": copies style from ONE layer to the others of the same kind, as one undo step.
// Pass `keys` to copy only those properties. Content, timing, position, photo slot, files and ids are never touched.
import { setClipSpeed } from './ops';
import { MOTIONS, applyMotion, clearMotion } from './presets';
import { setVideoSpeed } from '../video/videoClips';
import { restoreTransitions, stripTransitions } from './cuts';

const LIST = { text: 'textLayers', image: 'imageLayers', sound: 'audioClips', sticker: 'stickerLayers', shape: 'shapeLayers', line: 'lineLayers', effect: 'effects' };
const listOf = (d, kind) => d[LIST[kind]] ?? (d[LIST[kind]] = []);
const STYLE = {
    text: ['font', 'fill', 'stroke', 'strokeW', 'weight', 'size', 'rotation', 'skew', 'shake', 'behind', 'shadow', 'extrude', 'box', 'reveal', 'motion', 'opacity'],
    image: ['fit', 'crop', 'turn', 'flipX', 'flipY', 'filter', 'look', 'wash', 'back', 'blend', 'chroma', 'anchor', 'glow', 'glowColor', 'motion', 'opacity', 'blur', 'echo', 'mask', 'volume', 'speed'],
    sound: ['volume', 'muted', 'fadeIn', 'fadeOut', 'fx', 'speed', 'keepPitch', 'duck'],
    audio: ['volume', 'fadeIn', 'fadeOut'],
};
// stickers, shapes, lines and effects: every property is style except these
const CONTENT = new Set(['id', 'key', 'start', 'end', 'duration', 'trigger', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'from', 'to', 'points', 'path', 'type', 'shape', 'sticker', 'kind', 'text', 'emoji', 'src', 'name', 'hidden', 'z', 'editable', 'motionId']);
// keyframe tracks that together make up one "animation"
const TRACKS = { image: ['x', 'y', 'scale', 'rotation'], text: ['mx', 'my', 'scale', 'rot'], sticker: ['mx', 'my', 'scale', 'rotation', 'arrow', 'heart'], shape: ['mx', 'my', 'scale', 'rot', 'sx', 'sy'], line: ['head', 'tail'] };
const animated = (v) => Array.isArray(v) && v.length > 1;
const get = (kind, l, k) => {
    if (k !== 'motion') return l?.[k];
    const t = (TRACKS[kind] ?? []).filter(n => l?.[n] !== undefined).map(n => [n, l[n]]);
    return l?.motionId || t.length ? [l?.motionId ?? '', t] : undefined;
};
function copyMotion(d, kind, src, dst) {
    const preset = MOTIONS.find(m => m.id === src.motionId);
    if (preset) return applyMotion(dst, kind, preset, d.width, d.height); // re-timed to the target's own length
    clearMotion(dst, kind);
    for (const k of TRACKS[kind] ?? []) if (src[k] === undefined) delete dst[k]; else dst[k] = clone(src[k]);
}
const GROUPS = [['Font', ['font', 'weight']], ['Color', ['fill', 'color']], ['Size', ['size']], ['Outline', ['stroke', 'strokeW']], ['Shadow', ['shadow', 'extrude']], ['Box', ['box']],
    ['Animation', ['motion', 'reveal', 'shake']], ['Opacity', ['opacity']], ['Blend', ['blend']], ['Green screen', ['chroma']], ['Glow', ['glow', 'glowColor']], ['Angle', ['rotation', 'skew', 'angle', 'behind']],
    ['Filter', ['filter', 'look', 'wash']], ['Crop', ['fit', 'crop', 'turn', 'flipX', 'flipY']], ['Background', ['back']], ['Blur', ['blur', 'echo']], ['Mask', ['mask']],
    ['Volume', ['volume', 'muted']], ['Fades', ['fadeIn', 'fadeOut']], ['Voice effect', ['fx']], ['Speed', ['speed', 'keepPitch']], ['Ducking', ['duck']]];
const clone = (v) => JSON.parse(JSON.stringify(v));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const sourceOf = (d, sel) => (!sel || !(sel.kind === 'audio' || LIST[sel.kind]) ? null : sel.kind === 'audio' ? d.audio : d[LIST[sel.kind]]?.[sel.i]);
export const targetsOf = (d, sel) => {
    if (sel.kind === 'audio') return d.audioClips ?? [];
    const src = sourceOf(d, sel);
    return (d[LIST[sel.kind]] ?? []).filter((l, i) => i !== sel.i && (sel.kind !== 'effect' || l.type === src?.type));
};
export const styleKeys = (sel, ...layers) => STYLE[sel.kind] ?? [...new Set(layers.flatMap(l => Object.keys(l ?? {})))].filter(k => !CONTENT.has(k) && !TRACKS[sel.kind]?.includes(k)).concat(TRACKS[sel.kind] ? ['motion'] : []);

/** The selected layer without the keyframes a transition added to it (transitions have their own "apply to all"). */
export function viewOf(d, sel) {
    if (sel?.kind !== 'image') return sel && sourceOf(d, sel);
    const c = clone(d); stripTransitions(c); return sourceOf(c, sel);
}

export function applyToAll(d, sel, keys) {
    if (!sel || !sourceOf(d, sel)) return 0;
    const cuts = sel.kind === 'image' ? stripTransitions(d) : [];
    const src = sourceOf(d, sel), targets = targetsOf(d, sel);
    for (const dst of targets) {
        for (const k of keys ?? styleKeys(sel, src, dst)) {
            if (k === 'motion') copyMotion(d, sel.kind, src, dst);
            else if (src.motionId && animated(src[k])) continue; // the preset already wrote it
            else if (sel.kind === 'image' && (k === 'speed' || k === 'volume') && !(src.vid && dst.vid)) continue;
            else if (k === 'speed' && sel.kind === 'image') setVideoSpeed(d, d.imageLayers.indexOf(dst), src.speed ?? 1);
            else if (k === 'speed' && sel.kind === 'sound') { if ((dst.speed ?? 1) !== (src.speed ?? 1)) setClipSpeed(d, d.audioClips.indexOf(dst), src.speed ?? 1); }
            else if (src[k] === undefined) delete dst[k]; else dst[k] = clone(src[k]);
        }
    }
    restoreTransitions(d, cuts);
    return targets.length;
}
export const canApplyAll = (d, sel) => !!sourceOf(d, sel) && targetsOf(d, sel).length > 0;

/** Style properties that differ between the layer as it was (`before`) and now. */
export const changedKeys = (sel, before, now) => styleKeys(sel, before, now).filter(k => !same(get(sel.kind, before, k), get(sel.kind, now, k)));
/** One button per group of properties this layer actually has (or just changed). */
export function groupsFor(sel, src, changed) {
    const keys = styleKeys(sel, src).filter(k => get(sel.kind, src, k) !== undefined || changed.includes(k));
    const all = [...new Set([...keys, ...changed])];
    const out = GROUPS.map(([name, g]) => [name, g.filter(k => all.includes(k))]).filter(([, g]) => g.length);
    const other = all.filter(k => !GROUPS.some(([, g]) => g.includes(k)));
    return other.length ? [...out, ['Other', other]] : out;
}
