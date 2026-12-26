// Moving several timeline clips together (pure functions, so they can be unit-tested).
import { spans, placeAt } from './multi';

const nearest = (v, pts, th) => pts.reduce((b, p) => (Math.abs(p - v) < th && (b == null || Math.abs(p - v) < Math.abs(b - v)) ? p : b), null);

/**
 * How far the group may move when dragged by `dt` seconds.
 * The group stays rigid: clips keep their spacing, nothing starts before 0 and no visual clip passes the end.
 * Whichever clip edge is closest to a snap point wins. Returns { dt, snapAt }.
 */
export function groupDelta(project, items, dt, { points = [], threshold = 0, fps = 30 } = {}) {
    const sp = spans(project, items);
    if (!sp.length) return { dt: 0, snapAt: null };
    const min = -Math.min(...sp.map(x => x.s));
    const ends = sp.filter(x => x.m.kind !== 'audio' && x.m.kind !== 'sound').map(x => x.e); // music may run past the end of the video
    const max = ends.length ? Math.max(0, project.duration - Math.max(...ends)) : Infinity;
    let d = Math.round(dt * fps) / fps, snapAt = null, best = threshold;
    for (const x of sp) for (const edge of [x.s, x.e]) {
        const p = nearest(edge + dt, points, threshold);
        if (p != null && Math.abs(p - (edge + dt)) < best) { best = Math.abs(p - (edge + dt)); d = p - edge; snapAt = p; }
    }
    const c = Math.min(max, Math.max(min, d));
    return { dt: c, snapAt: c === d ? snapAt : null };
}

/** Applies a move. `origin` is the project as it was when the drag began, `draft` is the copy being edited. */
export function moveGroup(origin, draft, items, dt) {
    for (const x of spans(origin, items)) placeAt(draft, x.m, x.s + dt);
}
