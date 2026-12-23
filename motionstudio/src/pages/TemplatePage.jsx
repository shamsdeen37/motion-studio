import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listProjects } from '../editor/projects';
import { ChevronLeft, Download, Film, Image as ImageIcon, Music, Pause, Pencil, Play } from 'lucide-react';
import Stage from '../editor/Stage';
import MusicLibrary from '../editor/MusicLibrary';
import { AUDIO_EXT, VIDEO_EXT } from '../audio/extract';
import './template.css';
import { trackView } from '../hooks/track';
import NameDialog from '../components/NameDialog';

const PHOTO = 'image/jpeg,image/png,image/webp';
const noop = () => { };

function Pick({ accept, multiple, onFiles, icon: Icon, children }) {
    return (<label className="btn ghost sm tp-pick">{Icon && <Icon size={15}/>} {children}
        <input type="file" hidden multiple={multiple} accept={accept} onChange={e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) onFiles(f); }}/></label>);
}

export default function TemplatePage({ templateId, recordId, recordName, onOpen, onNew, name, reel, items, stage, playing, setPlaying, onPhoto, onPhotos, onVideo, onMusic, music, ready, busy, prog, url, fileName, onExport, onCancel, onEdit, status, saved }) {
    const reelUrl = String(reel?.url ?? reel ?? '');
    const [projects, setProjects] = useState([]), [naming, setNaming] = useState(false);
    useEffect(() => { listProjects().then(l => setProjects(l.filter(r => r.templateId === templateId))).catch(() => { }); }, [templateId, saved]);
    useEffect(() => { trackView(templateId); }, [templateId]);
    const done = items.filter(s => s.filled).length;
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
            <Stage {...stage} playing={playing} onPause={() => setPlaying(false)} sel={null} setSel={noop} commit={noop} begin={noop} end={noop} zoom={1} autoKey={false} onEditText={noop}/>
            <button className="btn sm" onClick={() => setPlaying(p => !p)}>{playing ? <><Pause size={15}/> Pause</> : <><Play size={15}/> Play</>}</button>
        </div>
        <div className="tp-side">
            {status && <p role="status">{status}</p>}
            {busy && <p role="status">Removing backgrounds…</p>}
            {!ready && <p>Fill all {items.length} slots to export or edit.</p>}
            {!prog && <div className="tp-actions">
                <button className="btn ghost" disabled={busy || !ready} onClick={onEdit}><Pencil size={16}/> Edit</button>
                <button className="btn" disabled={busy || !ready} onClick={onExport}><Download size={16}/> Export</button>
            </div>}
            {prog && <><progress max={prog.total} value={prog.frame}/><button className="btn ghost sm" onClick={onCancel}>Cancel export</button></>}
            {url && <><video src={url} controls playsInline/><a className="btn" href={url} download={fileName}>Download MP4</a></>}
            {items.length > 0 && <section>
                <h2>Photos and videos ({done}/{items.length})</h2>
                <div className="tp-slots">{items.map((s, i) => (<div key={i}>
                    <div className="tp-thumb">{s.thumb && <img src={s.thumb} alt=""/>}<b>{i + 1}</b></div>
                    <Pick accept={PHOTO} icon={ImageIcon} onFiles={f => onPhoto(i, f[0])}>Photo</Pick>
                    {s.canVideo && <Pick accept={['video/*', ...VIDEO_EXT.map(e => '.' + e)].join(',')} icon={Film} onFiles={f => onVideo(i, f[0])}>Video</Pick>}
                </div>))}</div>
                {items.length > 1 && <Pick accept={PHOTO} multiple icon={ImageIcon} onFiles={onPhotos}>Choose all photos at once</Pick>}
            </section>}
            <section>
                <h2>Music</h2>
                <p>{music || 'No music added. This is optional.'}</p>
                <Pick accept={['audio/*', 'video/*', ...[...AUDIO_EXT, ...VIDEO_EXT].map(e => '.' + e)].join(',')} icon={Music} onFiles={f => onMusic(f[0])}>From audio or video file</Pick>
                <MusicLibrary onPick={onMusic}/>
                {reelUrl.startsWith('https://') && <p><a href={reelUrl} target="_blank" rel="noreferrer">Open recommended reel</a></p>}
            </section>
        </div>
    </div>);
}
