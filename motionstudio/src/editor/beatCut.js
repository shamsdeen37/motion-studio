import { cutsOf, removeTransition } from './cuts';
import { isStacked } from './magnet';

/** Re-times the photos so every cut lands on a beat (every `step` beats). Returns an error message, or null when done. */
export function cutToBeats(d, step = 1) {
    const photos = d.imageLayers ?? [];
    if (!photos.length) return 'There are no photos to cut.';
    if (isStacked(d)) return 'This template layers photos on top of each other, so it can’t be re-cut.';
    const beats = [...(d.beats ?? [])].sort((a, b) => a - b).filter(b => b > 0.2);
    if (beats.length < photos.length * step) return `Not enough beats: ${photos.length * step} needed, ${beats.length} found.`;
    for (const c of cutsOf(d).filter(x => x.id)) removeTransition(d, c.a, c.b);
    let at = 0;
    [...photos].sort((a, b) => a.start - b.start).forEach((l, n) => { l.start = at; l.end = beats[(n + 1) * step - 1]; at = l.end; });
    const ends = ['imageLayers', 'textLayers', 'lineLayers', 'stickerLayers', 'shapeLayers'].flatMap(k => (d[k] ?? []).map(l => l.end));
    for (const e of d.effects ?? []) if (e.trigger !== 'beat') ends.push((e.start ?? 0) + e.duration);
    d.duration = +Math.max(1, ...ends).toFixed(3);
    return null;
}
