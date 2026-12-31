import ExportOptions from '../editor/ExportOptions';
import Wishlist from '../components/Wishlist';
import {useRef} from 'react';
import {Maximize2,Minimize2} from 'lucide-react';
import { useStagedAudio } from '../editor/AudioPick';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listProjects } from '../editor/projects';
import { ChevronLeft, Download, Film, Image as ImageIcon, Music, Pause, Pencil, Play } from 'lucide-react';
import Stage from '../editor/Stage';
import MusicLibrary from '../editor/MusicLibrary';
import { reelOf } from '../editor/EntryGate';
import ReelPlayer from '../components/ReelPlayer';
import AddingImages, { FillRest } from '../components/AddingImages';
import { AUDIO_EXT, VIDEO_EXT } from '../audio/extract';
import './template.css';
import { IMAGE_ACCEPT, VIDEO_ACCEPT } from '../media/formats';
import { trackView } from '../hooks/track';
import NameDialog from '../components/NameDialog';

const noop = () => { };

function Pick({ accept, multiple, onFiles, icon: Icon, children }) {
    return (<label className="btn ghost sm tp-pick">{Icon && <Icon size={15}/>} {children}
        <input type="file" hidden multiple={multiple} accept={accept} onChange={e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) onFiles(f); }}/></label>);
}

export default function TemplatePage({ commit, setTime, templateId, recordId, recordName, onOpen, onNew, name, template, reel, items, adding, onFillRest, stage, playing, setPlaying, onPhoto, onPhotos, onVideo, onMusic, music, ready, busy, prog, url, fileName, out, changeOut, onExport, onCancel, onEdit, status, saved }) {
    const reelUrl = reelOf(reel)?.url;
    const [choose, staged] = useStagedAudio(onMusic);
    const [projects, setProjects] = useState([]), [naming, setNaming] = useState(false);
    useEffect(() => { listProjects().then(l => setProjects(l.filter(r => r.templateId === templateId))).catch(() => { }); }, [templateId, saved]);
    useEffect(() => { trackView(templateId); }, [templateId]);
    const done = items.filter(s => s.filled).length;
    const repeatable = items.filter(s => s.photo).length;
    const dialog=useRef(null);
    const [wide,setWide]=useState(false);
    const player=<>
            <Stage {...stage} playing={playing} onPause={() => setPlaying(false)} sel={null} setSel={noop} commit={noop} begin={noop} end={noop} zoom={1} autoKey={false} onEditText={noop}/>
            <div className="ms-transport">
                <button aria-label={playing?'Pause':'Play'} onClick={()=>setPlaying(p=>!p)}>{playing?<Pause/>:<Play/>}</button>
                <input type="range" aria-label="Preview position" min={0} max={stage.tpl?.duration??1} step="0.01" value={stage.time??0} onChange={e=>{setPlaying(false);setTime(+e.target.value)}}/>
                <output>{(stage.time??0).toFixed(1)}s</output>
                <button aria-label={wide?'Close expanded preview':'Expand preview'} onClick={()=>{if(wide)dialog.current.close();else{setWide(true);dialog.current.showModal()}}}>{wide?<Minimize2/>:<Maximize2/>}</button>
            </div>
        </>;
    return (<div className="tp">
        <header><Link to="/explore" className="btn ghost sm"><ChevronLeft size={15}/> Templates</Link><h1>{name}</h1><small>{saved}</small></header>
            <div className="tp-projects">
                <select aria-label="Project" value={recordId} onChange={e => onOpen(e.target.value)}>
                    {!projects.some(r => r.id === recordId) && <option value={recordId}>{recordName}</option>}
                    {projects.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
                <button className="btn ghost sm" onClick={() => setNaming(true)}>New project</button>
            </div>
        {naming && <NameDialog title="New project" initial={`${name} ${projects.length + 1}`} onSubmit={n => { setNaming(false); onNew(n); }} onCancel={() => setNaming(false)}/>}
        <div className="tp-preview">
            {!wide && player}
            <dialog className="ms-screen" ref={dialog} aria-label="Expanded template preview" onClose={()=>setWide(false)}>{wide && player}</dialog>
        </div>
        <div className="tp-side">
            <Wishlist id={templateId} name={name}/>
            {!prog&&changeOut&&<details className="ms-export"><summary>Export settings · {out.res??Math.min(stage.tpl.width,stage.tpl.height)}p · {out.fps??stage.tpl.fps} fps</summary>
             <ExportOptions project={stage.tpl} value={out} onChange={changeOut}/></details>}
            {status && <p role="status">{status}</p>}
            {busy && <p role="status">Removing backgrounds…</p>}
            {!ready && <p>Fill all {items.length} slots to export or edit.</p>}
            {!prog && <div className="tp-actions">
                <button className="btn ghost" disabled={busy || !!adding || !ready} onClick={onEdit}><Pencil size={16}/> Edit</button>
                <button className="btn" disabled={busy || !!adding || !ready} onClick={onExport}><Download size={16}/> Export</button>
            </div>}
            {prog && <><progress max={prog.total} value={prog.frame}/><button className="btn ghost sm" onClick={onCancel}>Cancel export</button></>}
            {url && <><video src={url} controls playsInline/><a className="btn" href={url} download={fileName}>Download {fileName?.endsWith('.webm') ? 'WebM' : 'MP4'}</a></>}
            {reelUrl && <section><ReelPlayer reel={reel} small/></section>}
            <section>
                <h2>Music</h2>
                <p>{music || 'No music added. This is optional.'}</p>
                {reelUrl && <p>Use the <a href={reelUrl} target="_blank" rel="noopener noreferrer">reference reel</a> for inspiration. Add music you have permission to use.</p>}
                <Pick accept={['audio/*', 'video/*', ...[...AUDIO_EXT, ...VIDEO_EXT].map(e => '.' + e)].join(',')} icon={Music} onFiles={f => choose(f[0])}>Upload music or video</Pick>
                {staged}
                <MusicLibrary onPick={onMusic} template={template} limit={3} title="Or use royalty-free music"/>
            </section>
            {items.length > 0 && <section>
                <h2>Photos and videos ({done}/{items.length})</h2>
                {['Video recommended', 'Video needed', ''].map(note => {
                    const group = items.map((s, i) => [s, i]).filter(([s]) => (s.note ?? '') === note);
                    if (!group.length) return null;
                    return (<div key={note}>
                        {note ? <><h3>{note}</h3>{note === 'Video recommended' && <p>These spots look best with video. A photo works too.</p>}</>
                            : items.some(s => s.note) && <h3>Photos or videos</h3>}
                        <div className="tp-slots">{group.map(([s, i]) => (<div key={i}>
                    <div className="tp-thumb">{s.thumb && <img src={s.thumb} alt=""/>}<b>{i + 1}</b></div>
                    {s.canVideo && s.note && <Pick accept={VIDEO_ACCEPT} icon={Film} onFiles={f => onVideo(i, f[0])}>Video</Pick>}
                    {s.canPhoto && <Pick accept={IMAGE_ACCEPT} icon={ImageIcon} onFiles={f => onPhoto(i, f[0])}>Photo</Pick>}
                    {s.canVideo && !s.note && <Pick accept={VIDEO_ACCEPT} icon={Film} onFiles={f => onVideo(i, f[0])}>Video</Pick>}
                        </div>))}</div>
                    </div>);
                })}
                <AddingImages adding={adding}/>
                <div className="tp-bulk">
                    {items.length > 1 && !adding && <Pick accept={`${IMAGE_ACCEPT},${VIDEO_ACCEPT}`} multiple icon={ImageIcon} onFiles={onPhotos}>Choose all photos and videos at once</Pick>}
                    {!adding && <FillRest have={repeatable} missing={items.length - done} onFill={onFillRest}/>}
                </div>
            </section>}
        </div>
    </div>);
}
