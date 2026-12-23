export const hue = (name) => [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
export const Avatar = ({ name }) => <i className="ava" style={{ background: `hsl(${hue(name)} 60% 42%)` }}>{name.slice(0, 1).toUpperCase()}</i>;

/** Admin: one panel per creator with their output and bulk controls. */
export default function CreatorBoard({ items, busy, onOpen, onApprove, onUnpublish }) {
    const map = new Map();
    for (const t of items) { const n = t.createdByName ?? 'Imported'; map.set(n, [...(map.get(n) ?? []), t]); }
    return (<div className="board">{[...map].sort((a, b) => b[1].length - a[1].length).map(([name, list]) => {
        const by = (s) => list.filter(t => t.status === s).map(t => t.id);
        const live = by('approved'), review = by('review'), draft = by('draft');
        const cats = [...new Set(list.map(t => t.category))];
        return (<article key={name} className="maker" style={{ '--h': hue(name) }}>
            <header><Avatar name={name}/><div><strong>{name}</strong><span>{list.length} templates, latest {list.map(t => t.added ?? '').sort().at(-1) || 'unknown'}</span></div></header>
            <div className="meter" role="img" aria-label={`${live.length} live, ${review.length} in review, ${draft.length} drafts`}>
                <b style={{ flex: live.length, background: '#22c55e' }}/><b style={{ flex: review.length, background: '#f59e0b' }}/><b style={{ flex: draft.length, background: '#64748b' }}/></div>
            <p>{live.length} live, {review.length} in review, {draft.length} drafts</p>
            <p className="adm-muted">{cats.map(c => `${c} (${list.filter(t => t.category === c).length})`).join(', ')}</p>
            <div className="lib-actions">
                <button className="btn sm" onClick={() => onOpen(name)}>View templates</button>
                {review.length > 0 && <button className="btn ghost sm" disabled={busy} onClick={() => window.confirm(`Approve ${review.length} templates by ${name}?`) && onApprove(review)}>Approve {review.length}</button>}
                {live.length > 0 && <button className="btn ghost sm" disabled={busy} onClick={() => window.confirm(`Unpublish ${live.length} templates by ${name}?`) && onUnpublish(live)}>Unpublish all</button>}
            </div>
        </article>);
    })}</div>);
}
