import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { saveAudio as saveFile } from '../audio/store';
import { listProjects, putProject, removeProject } from '../editor/projects';
import { baseName } from '../audio/extract';
import { FRESH } from './render';

export default function PhotoHome() {
    const go = useNavigate();
    const [list, setList] = useState(null), [error, setError] = useState('');
    const refresh = () => listProjects().then(l => setList(l.filter(r => r.kind === 'photo'))).catch(() => { setList([]); setError('This browser is blocking local storage.'); });
    useEffect(() => { refresh(); }, []);
    async function create(file) {
        if (!file) return;
        try { (await createImageBitmap(file)).close(); } catch { return setError('This picture cannot be opened. Try a JPG, PNG or WebP.'); }
        const id = `photo_${Date.now().toString(36)}`, key = `${id}:img:0`;
        if (!(await saveFile(key, file))) return setError('Could not save the picture. Browser storage is full or blocked.');
        await putProject({ id, kind: 'photo', name: baseName(file.name), updated: Date.now(), project: FRESH, files: { images: [{ key }] } });
        go(`/photo/${id}`);
    }
    return (<div className="wrap" style={{ paddingTop: 32 }}>
        <h1>Photo editor</h1>
        <p><label className="btn" style={{ cursor: 'pointer' }}>Open a photo<input type="file" hidden accept="image/*" onChange={e => { create(e.target.files[0]); e.target.value = ''; }}/></label></p>
        {error && <p role="alert">{error}</p>}
        <h2>My photos</h2>
        {list === null ? <p>Loading…</p> : !list.length ? <p>No photos yet. Open one to start.</p> : list.map(r => (
            <p key={r.id}><Link to={`/photo/${r.id}`}><b>{r.name}</b></Link> <small>{new Date(r.updated).toLocaleString()}</small>{' '}
                <button className="btn ghost sm" onClick={() => { if (window.confirm(`Delete “${r.name}”? This cannot be undone.`)) removeProject(r).then(refresh); }}>Delete</button></p>))}
    </div>);
}
