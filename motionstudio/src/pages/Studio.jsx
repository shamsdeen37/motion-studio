import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FORMATS, listProjects, newProject, putProject, removeProject } from '../editor/projects';

function download(rec) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(rec, null, 2)], { type: 'application/json' }));
    a.download = `${rec.name.replace(/[^\w-]+/g, '-') || 'project'}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** The free editor's start page: make a blank video or reopen one. */
export default function Studio() {
    const go = useNavigate();
    const [list, setList] = useState(null), [error, setError] = useState('');
    const refresh = () => listProjects().then(l => setList(l.filter(r => r.kind !== 'photo'))).catch(() => { setList([]); setError('This browser is blocking local storage, so projects cannot be saved.'); });
    useEffect(() => { refresh(); }, []);
    async function create(w, h) {
        const rec = newProject(w, h);
        try { await putProject(rec); go(`/studio/${rec.id}`); } catch { setError('Could not create the project. Check that storage is allowed and not full.'); }
    }
    return (<div className="prose">
        <h1>Video editor</h1>
        <p>Start from a blank timeline. Your work is saved in this browser only.</p>
        <p>{FORMATS.map(([label, w, h]) => <button key={label} className="btn" style={{ margin: '0 8px 8px 0' }} onClick={() => create(w, h)}>New {label}</button>)}</p>
        {error && <p role="alert">{error}</p>}
        <h2>My projects</h2>
        {list === null ? <p>Loading…</p> : !list.length ? <p>No projects yet. Pick a size above to start one.</p> : list.map(rec => (
            <p key={rec.id} className="proj"><Link to={rec.templateId ? `/editor/${rec.templateId}${rec.id.split(':')[2] ? `?p=${rec.id.split(':')[2]}` : ''}` : `/studio/${rec.id}`}><b>{rec.name}</b></Link> · {rec.project.width}×{rec.project.height} · {new Date(rec.updated).toLocaleString()}{' '}
                <button className="btn ghost sm" onClick={() => download(rec)}>Download JSON</button>{' '}
                <button className="btn ghost sm" onClick={() => { if (window.confirm(`Delete “${rec.name}”? This cannot be undone.`)) removeProject(rec).then(refresh); }}>Delete</button></p>
        ))}
    </div>);
}
