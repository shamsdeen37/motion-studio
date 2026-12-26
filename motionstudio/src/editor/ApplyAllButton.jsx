import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { applyToAll, canApplyAll, changedKeys, groupsFor, sourceOf, targetsOf, viewOf } from './applyAll';
import './ApplyAllButton.css';

/** Sits at the top of whichever sheet is open (floats when none is). Keep it mounted: it remembers how the item looked when selected. */
export default function ApplyAllButton({ sel, project, commit }) {
    const base = useRef({ key: '', layer: null });
    const [host] = useState(() => Object.assign(document.createElement('div'), { className: 'apply-host' })), [more, setMore] = useState(false), [ask, setAsk] = useState(null), anchor = useRef(null);
    useEffect(() => {
        const sheet = document.querySelector('.ed-left.sheet, .ed-right.sheet, .ed-tsheet:not(.ed-right .ed-tsheet)');
        const head = sheet?.querySelector(':scope > .ts-head'), box = sheet ?? anchor.current;
        if (box && (host.parentElement !== box || (head && head.nextSibling !== host))) box.insertBefore(host, head ? head.nextSibling : box.firstChild);
    });
    useEffect(() => () => host.remove(), [host]);
    const src = sourceOf(project, sel), key = src ? `${sel.kind}:${sel.i ?? ''}` : '';
    const view = src ? viewOf(project, sel) : null;
    if (base.current.key !== key) base.current = { key, layer: view ? JSON.parse(JSON.stringify(view)) : null };
    const changed = src ? changedKeys(sel, base.current.layer, view) : [], groups = src ? groupsFor(sel, view, changed) : [];
    const names = groups.filter(([, g]) => g.some(k => changed.includes(k))).map(([n]) => n.toLowerCase());
    const apply = (keys) => {
        commit(d => { applyToAll(d, sel, keys); });
        base.current = { key, layer: JSON.parse(JSON.stringify(view)) };
    };
    const show = src && canApplyAll(project, sel);
    return (<div ref={anchor}>{createPortal(show ? <div className="apply-bar" role="toolbar" aria-label="Apply to all">
        {changed.length > 0 && <button className="on" onClick={() => setAsk({ key, keys: changed, what: names.join(', ') })}>Apply {names.join(', ')} to all</button>}
        <button onClick={() => setAsk({ key, what: 'all style' })}>All style to all</button>
        <button aria-expanded={more} onClick={() => setMore(m => !m)}>{more ? 'Less' : 'Choose'}</button>
        {more && groups.map(([name, keys]) => <button key={name} onClick={() => setAsk({ key, keys, what: name.toLowerCase() })}>{name}</button>)}
    </div> : null, host)}
    {show && ask?.key === key && createPortal(<div className="apply-ask" onClick={() => setAsk(null)}>
        <div role="alertdialog" aria-modal="true" aria-label="Apply to all" onClick={e => e.stopPropagation()}>
            <b>Apply {ask.what} to all?</b>
            <p>This replaces the {ask.what} on {targetsOf(project, sel).length} other item(s). You can undo it.</p>
            <button onClick={() => setAsk(null)}>Cancel</button>
            <button className="on" onClick={() => { apply(ask.keys); setAsk(null); }}>Apply to all</button>
        </div>
    </div>, document.body)}</div>);
}
