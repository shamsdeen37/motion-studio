// "Apply to all": copies the look of ONE layer onto every other layer of the same kind, as one undo step.
// Only style is copied. Text content, position in time, photo slot / video file and layer ids are never touched.
const LIST = { text: 'textLayers', image: 'imageLayers', sound: 'audioClips' };
const listOf = (d, kind) => d[LIST[kind]] ?? (d[LIST[kind]] = []);

const STYLE = {
    text: ['font', 'fill', 'stroke', 'strokeW', 'weight', 'size', 'rotation', 'skew', 'shake', 'behind', 'shadow', 'extrude', 'box', 'reveal',
        'scale', 'opacity', 'mx', 'my', 'rot'], // last five = animation keyframes
    image: ['fit', 'crop', 'turn', 'flipX', 'flipY', 'filter', 'look', 'wash', 'bg', 'background', 'scale', 'opacity', 'blur', 'txIn', 'txOut'],
    sound: ['volume', 'fadeIn', 'fadeOut'],
    audio: ['volume', 'fadeIn', 'fadeOut'],
};
const clone = (v) => JSON.parse(JSON.stringify(v));

/** Copies style from `src` onto `dst` (fields missing on src are removed from dst, so the result is identical). */
function copyStyle(src, dst, keys) { for (const k of keys) { if (src[k] === undefined) delete dst[k]; else dst[k] = clone(src[k]); } }

/**
 * applyToAll(draft, sel) -> number of layers changed.
 *  text / image (photo+video clips) / sound clips: every other layer of that kind gets sel's style.
 *  audio (the music): its volume + fades go to the music and to every sound clip.
 */
export function applyToAll(d, sel) {
    if (!sel) return 0;
    if (sel.kind === 'audio') {
        if (!d.audio) return 0;
        const src = d.audio, targets = listOf(d, 'sound');
        targets.forEach(c => copyStyle(src, c, STYLE.sound));
        return targets.length;
    }
    const keys = STYLE[sel.kind]; if (!keys) return 0;
    const list = listOf(d, sel.kind), src = list[sel.i]; if (!src) return 0;
    let n = 0;
    list.forEach((l, i) => { if (i !== sel.i) { copyStyle(src, l, keys); n++; } });
    return n;
}

export const canApplyAll = (d, sel) => !!sel && (sel.kind === 'audio' ? !!d.audio && (d.audioClips?.length ?? 0) > 0 : STYLE[sel.kind] && listOf(d, sel.kind).length > 1);
