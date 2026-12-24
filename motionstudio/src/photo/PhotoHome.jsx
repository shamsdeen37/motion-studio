import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { saveAudio as saveFile } from '../audio/store';
import { listProjects, putProject, removeProject } from '../editor/projects';
import { baseName } from '../audio/extract';
import { FRESH } from './render';
import { IMAGE_ACCEPT, toUsableImage } from '../media/formats';
import NameDialog from '../components/NameDialog';
import ProjectCard from '../components/ProjectCard';

export default function PhotoHome() {
    const go = useNavigate();
    const [list, setList] = useState(null), [error, setError] = useState('');
    const [picked, setPicked] = useState(null), [renaming, setRenaming] = useState(null);
    const refresh = () => listProjects().then(l => setList(l.filter(r => r.kind === 'photo'))).catch(() => { setList([]); setError('This browser is blocking local storage.'); });
    useEffect(() => { refresh(); }, []);
    async function pick(file) {
        if (!file) return;
        try { const img = await toUsableImage(file); (await createImageBitmap(img)).close(); setError(''); setPicked(img); } catch { setError('This picture cannot be opened.'); }
    }
    async function create(name) {
        const file = picked, id = `photo_${Date.now().toString(36)}`, key = `${id}:img:0`;
        setPicked(null);
        if (!(await saveFile(key, file))) return setError('Could not save the picture. Browser storage is full or blocked.');
        try { await putProject({ id, kind: 'photo', name, updated: Date.now(), project: FRESH, files: { images: [{ key }] } }); go(`/photo/${id}`); } catch { setError('Could not create the project.'); }
    }
    async function rename(name) {
        await putProject({ ...renaming, name }).catch(() => setError('Could not rename the project.'));
        setRenaming(null); refresh();
    }
    return (<div className="wrap sec">
        <div className="phead"><h1>Photo editor</h1><label className="btn" style={{ cursor: 'pointer' }}>New project<input type="file" hidden accept={IMAGE_ACCEPT} onChange={e => { pick(e.target.files[0]); e.target.value = ''; }}/></label></div>
        {error && <p role="alert">{error}</p>}
        {list === null ? <p>Loading…</p> : !list.length ? <p>No photos yet. Choose New project and pick a photo.</p> : [['Edited photos', list.filter(r => r.edited)], ['Not edited yet', list.filter(r => !r.edited)]].filter(([, l]) => l.length).map(([title, l]) => <section key={title}><h2>{title}</h2><div className="pgrid">{l.map(r => (
            <ProjectCard key={r.id} rec={r} to={`/photo/${r.id}`} onRename={() => setRenaming(r)}
                onDelete={() => { if (window.confirm(`Delete “${r.name}”? This cannot be undone.`)) removeProject(r).then(refresh); }}/>))}</div></section>)}
        {picked && <NameDialog title="New photo project" initial={baseName(picked.name)} onSubmit={create} onCancel={() => setPicked(null)}/>}
        {renaming && <NameDialog title="Rename project" initial={renaming.name} action="Rename" onSubmit={rename} onCancel={() => setRenaming(null)}/>}
    </div>);
}
