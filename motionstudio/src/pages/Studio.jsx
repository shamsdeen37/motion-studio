import Loader from '../components/Loader';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { FORMATS, listProjects, newProject, putProject, removeProject } from '../editor/projects';
import NameDialog from '../components/NameDialog';
import ProjectCard from '../components/ProjectCard';

function download(rec) {
    const a = document.createElement('a');
    const { thumb, ...data } = rec;
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `${rec.name.replace(/[^\w-]+/g, '-') || 'project'}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Where to reopen a project. A template edit with all its photos goes straight back into the editor. */
function linkTo(rec) {
    if (!rec.templateId) return `/studio/${rec.id}`;
    const q = new URLSearchParams(), p = rec.id.split(':')[2];
    if (p) q.set('p', p);
    const need = rec.project.requiredImages ?? 0;
    if ((rec.files?.images ?? []).filter(i => i.slot < need).length >= need) q.set('edit', '1');
    return `/editor/${rec.templateId}?${q}`;
}

/** The free editor's start page: saved projects first, then make a new one. */
export default function Studio() {
    const go = useNavigate();
    const [list, setList] = useState(null), [error, setError] = useState('');
    const [adding, setAdding] = useState(false), [format, setFormat] = useState(0), [renaming, setRenaming] = useState(null);
    const refresh = () => listProjects().then(l => setList(l.filter(r => r.kind !== 'photo'))).catch(() => { setList([]); setError('This browser is blocking local storage, so projects cannot be saved.'); });
    useEffect(() => { refresh(); }, []);
    async function create(name) {
        const [, w, h] = FORMATS[format];
        const rec = newProject(w, h);
        rec.name = rec.project.name = name;
        try { await putProject(rec); go(`/studio/${rec.id}`); } catch { setAdding(false); setError('Could not create the project. Check that storage is allowed and not full.'); }
    }
    async function rename(name) {
        await putProject({ ...renaming, name }).catch(() => setError('Could not rename the project.'));
        setRenaming(null); refresh();
    }
    return (<div className="wrap sec">
        <div className="phead"><h1>Video editor</h1><button className="btn" onClick={() => setAdding(true)}><Plus size={16}/> New project</button></div>
        {error && <p role="alert">{error}</p>}
        {list === null ? <Loader/> : !list.length ? <p>No projects yet. Choose New project to start one. Your work is saved in this browser.</p> : <div className="pgrid">{list.map(rec => (
            <ProjectCard key={rec.id} rec={rec} to={linkTo(rec)} detail={`${rec.project.width}×${rec.project.height}`} onRename={() => setRenaming(rec)} onDownload={() => download(rec)}
                onDelete={() => { if (window.confirm(`Delete “${rec.name}”? This cannot be undone.`)) removeProject(rec).then(refresh); }}/>))}</div>}
        {adding && <NameDialog title="New video project" initial="My video" onSubmit={create} onCancel={() => setAdding(false)}>
            <label>Size<select className="in" value={format} onChange={e => setFormat(+e.target.value)}>{FORMATS.map(([label], i) => <option key={label} value={i}>{label}</option>)}</select></label>
        </NameDialog>}
        {renaming && <NameDialog title="Rename project" initial={renaming.name} action="Rename" onSubmit={rename} onCancel={() => setRenaming(null)}/>}
    </div>);
}
