import useBack from '../hooks/useBack';
import { useEffect, useRef, useState } from 'react';
import './projects.css';

/** Popup that asks for a project name. onSubmit(name) gets a trimmed, non-empty name. */
export default function NameDialog({ title, initial = '', action = 'Create', onSubmit, onCancel, children }) {
    const ref = useRef(null), input = useRef(null);
    const [name, setName] = useState(initial);
    useBack(true, onCancel);
    useEffect(() => {
        const d = ref.current;
        if (!d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
        input.current.select();
    }, []);
    return (<dialog ref={ref} className="name-dlg" aria-label={title} onCancel={e => { e.preventDefault(); onCancel(); }}>
        <form onSubmit={e => { e.preventDefault(); if (name.trim()) onSubmit(name.trim()); }}>
            <h2>{title}</h2>
            <label>Project name<input ref={input} className="in" value={name} required autoFocus onChange={e => setName(e.target.value)}/></label>
            {children}
            <div className="row">
                <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>
                <button className="btn" disabled={!name.trim()}>{action}</button>
            </div>
        </form>
    </dialog>);
}
