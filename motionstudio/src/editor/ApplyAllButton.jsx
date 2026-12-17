import { useRef } from 'react';
import { applyToAll, canApplyAll, changedKeys, groupsFor, sourceOf } from './applyAll';
import './ApplyAllButton.css';

/** Floating bar for the selected item, so it is there on every tab and sheet. Keep it mounted: it remembers how the item looked when selected. */
export default function ApplyAllButton({ sel, project, commit }) {
    const base = useRef({ key: '', layer: null });
    const src = sourceOf(project, sel), key = src ? `${sel.kind}:${src.id ?? sel.i ?? ''}` : '';
    if (base.current.key !== key) base.current = { key, layer: src ? JSON.parse(JSON.stringify(src)) : null };
    if (!src || !canApplyAll(project, sel)) return null;
    const changed = changedKeys(sel, base.current.layer, src), groups = groupsFor(sel, src, changed);
    const names = groups.filter(([, g]) => g.some(k => changed.includes(k))).map(([n]) => n.toLowerCase());
    const apply = (keys) => {
        commit(d => { applyToAll(d, sel, keys); });
        base.current = { key, layer: JSON.parse(JSON.stringify(src)) };
    };
    return (<div className="apply-bar" role="toolbar" aria-label="Apply to all">
        <span>Apply to all</span>
        {changed.length > 0 && <button className="on" onClick={() => apply(changed)}>My change: {names.join(', ')}</button>}
        {groups.map(([name, keys]) => <button key={name} onClick={() => apply(keys)}>{name}</button>)}
        <button onClick={() => apply()}>All style</button>
    </div>);
}
