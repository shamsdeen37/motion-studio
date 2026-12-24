const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

/** Several cuts from one track. Set the handles, "Add section", repeat. list = [{ key, name, edit }] */
export default function Sections({ name, duration, edit, list = [], onChange }) {
    const add = () => {
        const next = [...list, { key: crypto.randomUUID(), name: `${name} ${list.length + 1}`, edit }];
        // move the handles to what is left, ready for the next section
        const rest = duration - edit.end > 0.5;
        onChange(next, { ...edit, start: rest ? edit.end : 0, end: +duration.toFixed(2) });
    };
    const rename = (key, value) => onChange(list.map(s => (s.key === key ? { ...s, name: value } : s)), edit);
    return (<div className="mu-sections">
        <button type="button" className="btn ghost sm" onClick={add}>＋ Add this section</button>
        {list.map(s => (<div className="mu-row" key={s.key}>
            <input className="in" aria-label="Section name" value={s.name} onChange={e => rename(s.key, e.target.value)}/>
            <small>{fmt(s.edit.start)} – {fmt(s.edit.end)}</small>
            <button type="button" className="btn ghost sm" onClick={() => onChange(list, s.edit)}>Select</button>
            <button type="button" className="btn ghost sm" onClick={() => onChange(list.filter(x => x.key !== s.key), edit)}>Remove</button>
        </div>))}
    </div>);
}
