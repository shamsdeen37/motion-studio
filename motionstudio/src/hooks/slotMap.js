// Where every picture lives in the `slots` array (Editor.jsx / useSlots.js).
//
//   0 .. R-1                 template photos          (R = base.requiredImages)
//   R .. 2R-1                cutouts of those photos  (same as before, so old templates keep working)
//   2R .. 2R+EXTRA_MAX-1     EXTRA photos the user adds beyond the template
//   next EXTRA_MAX           cutouts of the extra photos
//
// Nothing else needs to know these numbers: ask the map.

export const EXTRA_MAX = 40;

export function slotMap(R = 0) {
    const extraBase = 2 * R, extraCutBase = extraBase + EXTRA_MAX, total = extraCutBase + EXTRA_MAX;
    const kind = (s) => (s < R ? 'photo' : s < extraBase ? 'cut' : s < extraCutBase ? 'extra' : 'extraCut');
    const isCut = (s) => kind(s) === 'cut' || kind(s) === 'extraCut';
    const isExtra = (s) => kind(s) === 'extra' || kind(s) === 'extraCut';
    /** the slot that holds the background-removed version of photo `s` (null if `s` is already a cutout) */
    const cutOf = (s) => (kind(s) === 'photo' ? s + R : kind(s) === 'extra' ? s + EXTRA_MAX : null);
    /** the plain photo a cutout was made from (a photo maps to itself) */
    const photoOf = (s) => (kind(s) === 'cut' ? s - R : kind(s) === 'extraCut' ? s - EXTRA_MAX : s);
    /** first empty extra slot, or -1 when all EXTRA_MAX are used. `empty(i)` says whether slot i is free. */
    const nextExtra = (empty) => { for (let j = 0; j < EXTRA_MAX; j++) if (empty(extraBase + j)) return extraBase + j; return -1; };
    /** "Photo 3" or "Extra 2" */
    const label = (s) => { const p = photoOf(s); return isExtra(p) ? `Extra ${p - extraBase + 1}` : `Photo ${p + 1}`; };
    return { R, extraBase, extraCutBase, total, kind, isCut, isExtra, cutOf, photoOf, nextExtra, label };
}
