// "Apply to all": copies style from ONE layer to the others of the same kind, as one undo step.
// Pass `keys` to copy only those properties. Content, timing, position, photo slot, files and ids are never touched.
import { setClipSpeed } from './ops';

const LIST = { text: 'textLayers', image: 'imageLayers', sound: 'audioClips', sticker: 'stickerLayers', shape: 'shapeLayers', line: 'lineLayers', effect: 'effects' };
const listOf = (d, kind) => d[LIST[kind]] ?? (d[LIST[kind]] = []);
const STYLE = {
    text: ['font', 'fill', 'stroke', 'strokeW', 'weight', 'size', 'rotation', 'skew', 'shake', 'behind', 'shadow', 'extrude', 'box', 'reveal', 'scale', 'opacity', 'mx', 'my', 'rot'],
    image: ['fit', 'crop', 'turn', 'flipX', 'flipY', 'filter', 'look', 'wash', 'bg', 'background', 'scale', 'opacity', 'blur', 'txIn', 'txOut', 'mask'],
    sound: ['volume', 'muted', 'fadeIn', 'fadeOut', 'fx', 'speed', 'keepPitch', 'duck'],
    audio: ['volume', 'fadeIn', 'fadeOut'],
};
// stickers, shapes, lines and effects: every property is style except these
const CONTENT = new Set(['id', 'key', 'start', 'end', 'duration', 'trigger', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'from', 'to', 'points', 'path', 'type', 'shape', 'sticker', 'kind', 'text', 'emoji', 'src', 'name', 'hidden', 'z', 'editable']);
const GROUPS = [['Font', ['font', 'weight']], ['Color', ['fill', 'color']], ['Size', ['size']], ['Outline', ['stroke', 'strokeW']], ['Shadow', ['shadow', 'extrude']], ['Box', ['box']],
    ['Animation', ['reveal', 'shake', 'scale', 'opacity', 'mx', 'my', 'rot', 'head', 'tail', 'arrow', 'heart', 'sx', 'sy']], ['Angle', ['rotation', 'skew', 'angle', 'behind']],
    ['Filter', ['filter', 'look', 'wash']], ['Crop', ['fit', 'crop', 'turn', 'flipX', 'flipY']], ['Background', ['bg', 'background']], ['Blur', ['blur']], ['Mask', ['mask']], ['Transition', ['txIn', 'txOut']],
    ['Volume', ['volume', 'muted']], ['Fades', ['fadeIn', 'fadeOut']], ['Voice effect', ['fx']], ['Speed', ['speed', 'keepPitch']], ['Ducking', ['duck']]];
const clone = (v) => JSON.parse(JSON.stringify(v));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export const sourceOf = (d, sel) => (!sel || !(sel.kind === 'audio' || LIST[sel.kind]) ? null : sel.kind === 'audio' ? d.audio : d[LIST[sel.kind]]?.[sel.i]);
export const targetsOf = (d, sel) => {
    if (sel.kind === 'audio') return d.audioClips ?? [];
    const src = sourceOf(d, sel);
    return (d[LIST[sel.kind]] ?? []).filter((l, i) => i !== sel.i && (sel.kind !== 'effect' || l.type === src?.type));
};
export const styleKeys = (sel, ...layers) => STYLE[sel.kind] ?? [...new Set(layers.flatMap(l => Object.keys(l ?? {})))].filter(k => !CONTENT.has(k));

export function applyToAll(d, sel, keys) {
    const src = sel && sourceOf(d, sel); if (!src) return 0;
    const targets = targetsOf(d, sel);
    for (const dst of targets) {
        for (const k of keys ?? styleKeys(sel, src, dst)) {
            if (k === 'speed' && sel.kind !== 'audio') { if ((dst.speed ?? 1) !== (src.speed ?? 1)) setClipSpeed(d, d.audioClips.indexOf(dst), src.speed ?? 1); }
            else if (src[k] === undefined) delete dst[k]; else dst[k] = clone(src[k]);
        }
    }
    return targets.length;
}
export const canApplyAll = (d, sel) => !!sourceOf(d, sel) && targetsOf(d, sel).length > 0;

/** Style properties that differ between the layer as it was (`before`) and now. */
export const changedKeys = (sel, before, now) => styleKeys(sel, before, now).filter(k => !same(before?.[k], now?.[k]));
/** One button per group of properties this layer actually has (or just changed). */
export function groupsFor(sel, src, changed) {
    const keys = styleKeys(sel, src).filter(k => src[k] !== undefined || changed.includes(k));
    const all = [...new Set([...keys, ...changed])];
    const out = GROUPS.map(([name, g]) => [name, g.filter(k => all.includes(k))]).filter(([, g]) => g.length);
    const other = all.filter(k => !GROUPS.some(([, g]) => g.includes(k)));
    return other.length ? [...out, ['Other', other]] : out;
}
