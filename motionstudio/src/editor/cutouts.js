// Pure helpers for "background removed" layers. They only talk to a slotMap (hooks/slotMap.js), never to raw slot numbers,
// so template photos and extra photos behave the same.

/** Photo slots (template photos AND extras) that at least one non-video layer shows as a cutout, ascending. */
export function neededPhotos(layers, sm) {
    return [...new Set(layers.filter(l => !l.vid && sm.isCut(l.slot)).map(l => sm.photoOf(l.slot)))].sort((a, b) => a - b);
}

/**
 * Switch layers between the plain photo and its cutout.
 * on: the layer shows the cutout (fallback = the plain photo until the cutout is ready). off: the plain photo again.
 * `only` = one layer index, or null for every non-video layer. Also keeps d.cutouts (the count of TEMPLATE cutout slots in use).
 */
export function switchCutout(d, sm, on, only = null) {
    d.imageLayers.forEach((l, i) => {
        if (l.vid || (only != null && i !== only)) return;
        if (on) {
            const c = sm.cutOf(l.slot);       // null when the layer already shows a cutout
            if (c == null) return;
            l.fallback = l.slot; l.slot = c;
        } else {
            if (!sm.isCut(l.slot)) return;
            l.slot = sm.photoOf(l.slot); l.fallback = l.slot;
        }
    });
    d.cutouts = Math.max(0, ...d.imageLayers.filter(l => !l.vid && sm.kind(l.slot) === 'cut').map(l => l.slot - sm.R + 1));
}

/** A new layer on top showing the cutout of photo slot `k` (a template photo or an extra). Returns the layer. */
export function cutoutLayer(sm, k, start, end) {
    return { slot: sm.cutOf(k), fallback: k, start, end };
}
