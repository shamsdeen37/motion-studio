import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { applyToAll, canApplyAll, changedKeys, groupsFor, sourceOf } from './applyAll';
import './ApplyAllButton.css';

/** Sits at the top of whichever sheet is open (floats when none is). Keep it mounted: it remembers how the item looked when selected. */
export default function ApplyAllButton({ sel, project, commit }) {
    const base = useRef({ key: '', layer: null });
    const [host] = useState(() => Object.assign(document.createElement('div'), { className: 'apply-host' })), [more, setMore] = useState(false), anchor = useRef(null);
    useEffect(() => {
        const sheet = document.querySelector('.ed-left.sheet, .ed-right.sheet, .ed-tsheet:not(.ed-right .ed-tsheet)');
        const head = sheet?.querySelector(':scope > .ts-head'), box = sheet ?? anchor.current;
        if (box && (host.parentElement !== box || (head && head.nextSibling !== host))) box.insertBefore(host, head ? head.nextSibling : box.firstChild);
    });
    useEffect(() => () => host.remove(), [host]);
    const src = sourceOf(project, sel), key = src ? `${sel.kind}:${src.id ?? sel.i ?? ''}` : '';
    if (base.current.key !== key) base.current = { key, layer: src ? JSON.parse(JSON.stringify(src)) : null };
    const changed = src ? changedKeys(sel, base.current.layer, src) : [], groups = src ? groupsFor(sel, src, changed) : [];
    const names = groups.filter(([, g]) => g.some(k => changed.includes(k))).map(([n]) => n.toLowerCase());
    const apply = (keys) => {
        commit(d => { applyToAll(d, sel, keys); });
        base.current = { key, layer: JSON.parse(JSON.stringify(src)) };
    };
    const show = src && canApplyAll(project, sel);
    return (<div ref={anchor}>{createPortal(show ? <div className="apply-bar" role="toolbar" aria-label="Apply to all">
        <button className="on" onClick={() => apply(changed.length ? changed : undefined)}>Apply {names.join(', ') || 'style'} to all</button>
        <button aria-expanded={more} onClick={() => setMore(m => !m)}>{more ? 'Less' : 'Choose'}</button>
        {more && groups.map(([name, keys]) => <button key={name} onClick={() => apply(keys)}>{name}</button>)}
    </div> : null, host)}</div>);
}
