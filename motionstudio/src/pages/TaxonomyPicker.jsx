import { useState } from 'react';
import './templateForm.css';

const name = (x) => (typeof x.label === 'string' ? x.label : x.label?.en ?? x.id);

/** Searchable, grouped single choice. */
export function Picker({ title, list, value, onPick, none }) {
    const [q, setQ] = useState(''), [open, setOpen] = useState(false);
    const s = q.trim().toLowerCase();
    const hits = list.filter(x => !s || `${name(x)} ${x.label?.ta ?? ''} ${x.group ?? ''} ${(x.subs ?? []).join(' ')}`.toLowerCase().includes(s));
    const groups = [...new Set(hits.map(x => x.group ?? 'Other'))];
    const current = list.find(x => x.id === value);
    const pick = (id) => { onPick(id); setOpen(false); setQ(''); };
    return (<div className="tf-field"><span>{title}</span>
        <button type="button" className="tf-select" aria-expanded={open} onClick={() => setOpen(!open)}>{current ? name(current) : value || 'None'}</button>
        {open && <div className="tf-pop">
            <input className="in" autoFocus aria-label={`Search ${title}`} placeholder={`Search ${title.toLowerCase()}`} value={q} onChange={e => setQ(e.target.value)}/>
            {none && <button type="button" className="tf-chip" onClick={() => pick('')}>None</button>}
            {groups.map(g => <div key={g}><h5>{g}</h5>{hits.filter(x => (x.group ?? 'Other') === g).map(x =>
                <button type="button" key={x.id} className="tf-chip" aria-pressed={x.id === value} onClick={() => pick(x.id)}>{name(x)}</button>)}</div>)}
            {!hits.length && <p>No match. Add it under Categories, festivals and languages.</p>}
        </div>}
    </div>);
}

export const splitTags = (s) => String(s ?? '').split(',').map(t => t.trim().toLowerCase()).filter(Boolean);

/** Type and press Enter or comma; tap a suggestion to add it. */
export function TagInput({ value, suggestions, onChange }) {
    const [text, setText] = useState(''), [all, setAll] = useState(false);
    const tags = splitTags(value);
    const set = (next) => onChange([...new Set(next)].join(', '));
    const add = (raw) => { set([...tags, ...splitTags(raw)]); setText(''); };
    const free = suggestions.filter(t => !tags.includes(t) && t.includes(text.toLowerCase()));
    return (<div className="tf-field"><span>Tags</span>
        <div>{tags.map(t => <button type="button" key={t} className="tf-chip" aria-pressed="true" aria-label={`Remove ${t}`} onClick={() => set(tags.filter(x => x !== t))}>{t} ×</button>)}</div>
        <input className="in" aria-label="Add tag" placeholder="Type a tag, press Enter" value={text}
            onChange={e => (e.target.value.endsWith(',') ? add(e.target.value) : setText(e.target.value))}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(text); } }} onBlur={() => text && add(text)}/>
        <div className={all ? 'tf-all' : undefined}>{(all ? free : free.slice(0, 14)).map(t => <button type="button" key={t} className="tf-chip" onMouseDown={e => e.preventDefault()} onClick={() => add(t)}>+ {t}</button>)}</div>
        {free.length > 14 && <button type="button" className="tf-chip" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${free.length} tags`}</button>}
    </div>);
}
