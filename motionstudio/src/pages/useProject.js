import { useCallback, useEffect, useRef, useState } from 'react';
import { clone, initialState, pushState, redoState, undoState } from './history';

const KEY = (id) => `motionstudio:project:${id}`;

/**
 * Editable copy of a template with undo/redo and autosave (localStorage).
 * persist=false (admin mode): ignore and never write the visitor-style autosave, so the admin always edits the real template.
 *
 * commit(fn, mergeKey): fn mutates a draft copy.
 *   - calls with the same mergeKey within 700ms become one undo step (slider / number-field edits)
 *   - between begin() and end() EVERY commit is one single undo step. Use this for pointer drags
 *     (moving a clip, dragging a layer on the preview), however long the drag takes.
 */
export function useProject(base, { persist = true } = {}) {
    const init = () => {
        let saved = null;
        if (persist) try { const s = localStorage.getItem(KEY(base.id)); if (s) saved = JSON.parse(s); } catch { /* ignore */ }
        return initialState(saved ?? clone(base), !!saved);
    };
    const [state, setState] = useState(init);
    const ref = useRef(state);
    const last = useRef({ k: null, t: 0 });
    const gesture = useRef(null);
    const set = (ns) => { ref.current = ns; setState(ns); };

    const commit = useCallback((fn, mergeKey) => {
        const s = ref.current, draft = clone(s.present);
        fn(draft);
        const now = Date.now(), g = gesture.current;
        const merge = g ? g.pushed : !!(mergeKey && last.current.k === mergeKey && now - last.current.t < 700);
        if (g) g.pushed = true;
        last.current = { k: g ? null : (mergeKey ?? null), t: now };
        set(pushState(s, draft, merge));
    }, []);
    const begin = useCallback(() => { gesture.current = { pushed: false }; }, []);
    const end = useCallback(() => { gesture.current = null; last.current = { k: null, t: 0 }; }, []);

    const undo = useCallback(() => { last.current = { k: null, t: 0 }; set(undoState(ref.current)); }, []);
    const redo = useCallback(() => { last.current = { k: null, t: 0 }; set(redoState(ref.current)); }, []);
    const reset = useCallback(() => { if (persist) try { localStorage.removeItem(KEY(base.id)); } catch { /* ignore */ } set(initialState(clone(base))); }, [base, persist]);
    const replaceAll = useCallback((p) => { set(pushState(ref.current, clone(p), false)); }, []);

    useEffect(() => { // debounced autosave
        if (!persist || !state.edited) return;
        const h = setTimeout(() => { try { localStorage.setItem(KEY(base.id), JSON.stringify(state.present)); } catch { /* storage full */ } }, 400);
        return () => clearTimeout(h);
    }, [state.present, state.edited, base.id, persist]);

    return { project: state.present, commit, begin, end, undo, redo, reset, replaceAll, canUndo: state.past.length > 0, canRedo: state.future.length > 0, edited: state.edited };
}

let n = 0;
export const uid = (p) => `${p}_${Date.now().toString(36)}${(n++).toString(36)}`;
