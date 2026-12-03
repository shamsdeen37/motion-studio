// Pure undo/redo state helpers (kept separate from React so they can be unit-tested).
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const MAX_UNDO = 100;

export const initialState = (present, edited = false) => ({ present, past: [], future: [], edited });

/** merge = true folds this change into the previous undo step instead of creating a new one. */
export function pushState(s, draft, merge) {
    return { present: draft, past: merge ? s.past : [...s.past.slice(-(MAX_UNDO - 1)), s.present], future: [], edited: true };
}
export function undoState(s) {
    if (!s.past.length) return s;
    return { present: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.present, ...s.future], edited: true };
}
export function redoState(s) {
    if (!s.future.length) return s;
    return { present: s.future[0], past: [...s.past, s.present], future: s.future.slice(1), edited: true };
}
