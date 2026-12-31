import '../fonts.js';
import { isIOS } from '../media/device';
import { photoAdvice } from '../media/phonePhotos';
import Loader from '../components/Loader';
import { guarded } from '../cache/crashGuard';
import { photoLimit } from '../media/formats';
import Gallery from './Gallery';import {useRef} from 'react';
import WorkspaceHero from '../components/WorkspaceHero';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { deleteAudio,saveAudio as saveFile } from '../audio/store';
import { listProjects, putProject, removeProject } from '../editor/projects';
import { baseName } from '../audio/extract';
import { FRESH } from './render';
import { IMAGE_ACCEPT, toUsableImage } from '../media/formats';
import NameDialog from '../components/NameDialog';
import ProjectCard from '../components/ProjectCard';

export default function PhotoHome() {
    const multi=useRef([]),art=useRef(null),input=useRef();const go = useNavigate();
    const [list, setList] = useState(null), [error, setError] = useState('');
    const [picked, setPicked] = useState(null), [renaming, setRenaming] = useState(null);
    const [progress, show] = useState('');
    const active = useRef(false);
    const loading = async text => {
        show(text);
        await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
    };
    const refresh = () => listProjects().then(l => setList(l.filter(r => r.kind === 'photo'))).catch(() => { setList([]); setError('This browser is blocking local storage.'); });
    useEffect(() => { refresh(); }, []);
    async function pick(file) {
        if (!file || active.current) return;
        active.current = true;
        setError('');
        try {
            const total = multi.current.length + 1;
            await loading(total > 1 ? 'Preparing collage · 1 of ' + total : 'Preparing photo…');
            const img = await guarded('photo', () => toUsableImage(file, photoLimit(total)));
            setPicked(img);
        } catch {
            multi.current = [];
            setError('Could not open this photo. ' + photoAdvice);
        } finally { active.current = false; show(''); }
    }
    async function create(name) {
        if (active.current) return;
        active.current = true;
        const file = picked, id = `photo_${Date.now().toString(36)}`, key = `${id}:img:0`;
        setPicked(null);
        const batch=multi.current;multi.current=[];
        const saved=[],layers=[];
        try {
            await loading('Saving photo 1 of ' + (batch.length + 1));
            if(!(await saveFile(key,file)))throw Error();
            saved.push(key);
            for(const f of batch){
                await loading('Preparing photo ' + (saved.length+1) + ' of ' + (batch.length+1));
                const img=await guarded('photo', () => toUsableImage(f, photoLimit(batch.length+1))),uid=crypto.randomUUID(),ref=id+':layer:'+uid;
                if(!(await saveFile(ref,img)))throw Error();
                saved.push(ref);
                const i=layers.length;
                layers.push({id:uid,key:ref,x:.28+((i+1)%3)*.22,y:.28+((i+1)%4)*.14,size:46,angle:0,opacity:100,blend:'source-over'})
            }
            const images=[{key}];
            if(layers.length)images.push({key:id+':edited'},...layers.map(l=>({key:l.key})));
            await loading(layers.length ? 'Building your collage…' : 'Opening editor…');
            await putProject({id,kind:'photo',name,updated:Date.now(),project:{...FRESH,art:art.current,layers,collage:layers.length?'Auto grid':null},files:{images}});
            go('/photo/'+id);
        } catch {
            await Promise.allSettled(saved.map(deleteAudio));
            setError('Could not save photo ' + Math.min(saved.length+1,batch.length+1) + '. Check free space. ' + photoAdvice);
            active.current = false;
            show('');
        }
    }
    async function rename(name) {
        await putProject({ ...renaming, name }).catch(() => setError('Could not rename the project.'));
        setRenaming(null); refresh();
    }
    return (<div className="wrap sec work-home">
        {progress && <Loader text={progress}/>}
        {error && <p role="alert" style={{padding:12}}>{error}</p>}
        <WorkspaceHero photo><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><label className="btn" style={{ cursor: 'pointer' }}>New project<input type="file" hidden accept={IMAGE_ACCEPT} onChange={e => { multi.current=[];art.current=null;pick(e.target.files[0]); e.target.value = ''; }}/></label><label className="btn ghost" style={{cursor:'pointer'}}>New collage<input type="file" hidden multiple accept={IMAGE_ACCEPT} onChange={e=>{const [first,...rest]=e.target.files;multi.current=rest;art.current=null;pick(first);e.target.value=''}}/></label>
        {isIOS && <label className="btn ghost">Browse Files for photos<input type="file" hidden multiple aria-label="Photos from Files" onChange={e=>{
            const [first,...rest]=e.target.files;
            e.target.value='';
            if(!first)return;
            multi.current=rest;art.current=null;pick(first);
        }}/></label>}</div></WorkspaceHero>
        <input ref={input} type="file" hidden accept={IMAGE_ACCEPT} onChange={e=>{pick(e.target.files[0]);e.target.value=''}}/>
        <Gallery start={(id,img)=>{multi.current=[];art.current=id;if(img)setPicked(img);else input.current.click()}}/>
        <h2 className="work-title">Your projects</h2>

        {list === null ? <p>Loading…</p> : !list.length ? <p className="work-empty">Choose New project to open your first photo. Projects are saved in this browser.</p> : [['Edited photos', list.filter(r => r.edited)], ['Not edited yet', list.filter(r => !r.edited)]].filter(([, l]) => l.length).map(([title, l]) => <section key={title}><h2>{title}</h2><div className="pgrid">{l.map(r => (
            <ProjectCard key={r.id} rec={r} to={`/photo/${r.id}`} onRename={() => setRenaming(r)}
                onDelete={() => { if (window.confirm(`Delete “${r.name}”? This cannot be undone.`)) removeProject(r).then(refresh); }}/>))}</div></section>)}
        {picked && <NameDialog title="New photo project" initial={baseName(picked.name)} onSubmit={create} onCancel={() => {multi.current=[];setPicked(null)}}/>}
        {renaming && <NameDialog title="Rename project" initial={renaming.name} action="Rename" onSubmit={rename} onCancel={() => setRenaming(null)}/>}
    </div>);
}
