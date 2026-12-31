import '../fonts.js';
import WorkspaceHero from '../components/WorkspaceHero';
import Loader from '../components/Loader';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { FORMATS, listProjects, newProject, putProject, removeProject } from '../editor/projects';
import NameDialog from '../components/NameDialog';
import ProjectCard from '../components/ProjectCard';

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
    const [search,setSearch]=useState(''),[sort,setSort]=useState('recent');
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
    const filtered=(list??[]).filter(r=>String(r.name??'Untitled').toLowerCase().includes(search.trim().toLowerCase())).sort((a,b)=>sort==='name'?String(a.name??'').localeCompare(String(b.name??'')):b.updated-a.updated);
    return (<div className="wrap sec work-home">
        <WorkspaceHero><button className="btn" onClick={() => setAdding(true)}><Plus size={16}/> New project</button> <Link className="media-check" to="/compatibility">Check a media file</Link></WorkspaceHero>
        <h2 className="work-title">Your projects</h2>
        {error && <p role="alert">{error}</p>}
        {!!list?.length&&<div className="workspace-filters"><label><span>Find your projects</span><input className="in" type="search" placeholder="Search projects" value={search} onChange={e=>setSearch(e.target.value)}/></label><label><span>Sort by</span><select className="in" value={sort} onChange={e=>setSort(e.target.value)}><option value="recent">Recently edited</option><option value="name">Name A–Z</option></select></label></div>}
        {!!list?.length&&!filtered.length&&<p className="muted">No project matches that name.</p>}
        {list === null ? <Loader/> : !list.length ? <p className="work-empty">No projects yet. Choose New project to start one. Your work is saved in this browser.</p> : <div className="pgrid">{filtered.map(rec => (
            <ProjectCard key={rec.id} rec={rec} to={linkTo(rec)} detail={`${rec.project.width}×${rec.project.height}`} onRename={() => setRenaming(rec)}
                onDelete={() => { if (window.confirm(`Delete “${rec.name}”? This cannot be undone.`)) removeProject(rec).then(refresh).catch(()=>setError('Could not delete this project. Try again.')); }}/>))}</div>}
        {adding && <NameDialog title="New video project" initial="My video" onSubmit={create} onCancel={() => setAdding(false)}>
            <label>Size<select className="in" value={format} onChange={e => setFormat(+e.target.value)}>{FORMATS.map(([label], i) => <option key={label} value={i}>{label}</option>)}</select></label>
        </NameDialog>}
        {renaming && <NameDialog title="Rename project" initial={renaming.name} action="Rename" onSubmit={rename} onCancel={() => setRenaming(null)}/>}
    </div>);
}
