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
    const refresh = () => listProjects().then(l => setList(l.filter(r => r.kind === 'photo'))).catch(() => { setList([]); setError('This browser is blocking local storage.'); });
    useEffect(() => { refresh(); }, []);
    async function pick(file) {
        if (!file) return;
        try { const img = await toUsableImage(file); (await createImageBitmap(img)).close(); setError(''); setPicked(img); } catch { setError('This picture cannot be opened.'); }
    }
    async function create(name) {
        const file = picked, id = `photo_${Date.now().toString(36)}`, key = `${id}:img:0`;
        setPicked(null);
        const batch=multi.current;multi.current=[];
        const saved=[],layers=[];
        try {
            if(!(await saveFile(key,file)))throw Error();
            saved.push(key);
            for(const f of batch){
                const img=await toUsableImage(f),uid=crypto.randomUUID(),ref=id+':layer:'+uid;
                (await createImageBitmap(img)).close();
                if(!(await saveFile(ref,img)))throw Error();
                saved.push(ref);
                const i=layers.length;
                layers.push({id:uid,key:ref,x:.28+((i+1)%3)*.22,y:.28+((i+1)%4)*.14,size:46,angle:0,opacity:100,blend:'source-over'})
            }
            const images=[{key}];
            if(layers.length)images.push({key:id+':edited'},...layers.map(l=>({key:l.key})));
            await putProject({id,kind:'photo',name,updated:Date.now(),project:{...FRESH,art:art.current,layers,collage:layers.length?'Auto grid':null},files:{images}});
            go('/photo/'+id);
        }catch{await Promise.all(saved.map(deleteAudio));setError('Could not save the project. Check image formats and local storage.')}
    }
    async function rename(name) {
        await putProject({ ...renaming, name }).catch(() => setError('Could not rename the project.'));
        setRenaming(null); refresh();
    }
    return (<div className="wrap sec work-home">
        <WorkspaceHero photo><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><label className="btn" style={{ cursor: 'pointer' }}>New project<input type="file" hidden accept={IMAGE_ACCEPT} onChange={e => { multi.current=[];art.current=null;pick(e.target.files[0]); e.target.value = ''; }}/></label><label className="btn ghost" style={{cursor:'pointer'}}>New collage<input type="file" hidden multiple accept={IMAGE_ACCEPT} onChange={e=>{const [first,...rest]=e.target.files;multi.current=rest;art.current=null;pick(first);e.target.value=''}}/></label></div></WorkspaceHero>
        <input ref={input} type="file" hidden accept={IMAGE_ACCEPT} onChange={e=>{pick(e.target.files[0]);e.target.value=''}}/>
        <Gallery start={(id,img)=>{multi.current=[];art.current=id;if(img)setPicked(img);else input.current.click()}}/>
        <h2 className="work-title">Your projects</h2>
        {error && <p role="alert">{error}</p>}
        {list === null ? <p>Loading…</p> : !list.length ? <p className="work-empty">Choose New project to open your first photo. Projects are saved in this browser.</p> : [['Edited photos', list.filter(r => r.edited)], ['Not edited yet', list.filter(r => !r.edited)]].filter(([, l]) => l.length).map(([title, l]) => <section key={title}><h2>{title}</h2><div className="pgrid">{l.map(r => (
            <ProjectCard key={r.id} rec={r} to={`/photo/${r.id}`} onRename={() => setRenaming(r)}
                onDelete={() => { if (window.confirm(`Delete “${r.name}”? This cannot be undone.`)) removeProject(r).then(refresh); }}/>))}</div></section>)}
        {picked && <NameDialog title="New photo project" initial={baseName(picked.name)} onSubmit={create} onCancel={() => setPicked(null)}/>}
        {renaming && <NameDialog title="Rename project" initial={renaming.name} action="Rename" onSubmit={rename} onCancel={() => setRenaming(null)}/>}
    </div>);
}
