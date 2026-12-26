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

export default function TemplatePage({ templateId, recordId, recordName, onOpen, onNew, name, template, reel, items, adding, onFillRest, stage, playing, setPlaying, onPhoto, onPhotos, onVideo, onMusic, music, ready, busy, prog, url, fileName, onExport, onCancel, onEdit, status, saved }) {
    const reelUrl = reelOf(reel)?.url;
    const [choose, staged] = useStagedAudio(onMusic);
    const [projects, setProjects] = useState([]), [naming, setNaming] = useState(false);
    useEffect(() => { listProjects().then(l => setProjects(l.filter(r => r.templateId === templateId))).catch(() => { }); }, [templateId, saved]);
    useEffect(() => { trackView(templateId); }, [templateId]);
    const done = items.filter(s => s.filled).length;
    const repeatable = items.filter(s => s.photo).length;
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
                <button className="btn ghost" disabled={busy || !!adding || !ready} onClick={onEdit}><Pencil size={16}/> Edit</button>
                <button className="btn" disabled={busy || !!adding || !ready} onClick={onExport}><Download size={16}/> Export</button>
            </div>}
            {prog && <><progress max={prog.total} value={prog.frame}/><button className="btn ghost sm" onClick={onCancel}>Cancel export</button></>}
            {url && <><video src={url} controls playsInline/><a className="btn" href={url} download={fileName}>Download MP4</a></>}
            {reelUrl && <section><ReelPlayer reel={reel} small/></section>}
            <section>
                <h2>Music</h2>
                <p>{music || 'No music added. This is optional.'}</p>
                {reelUrl && <p>For the original song, download the music or video from the <a href={reelUrl} target="_blank" rel="noreferrer">reference reel</a>, then upload that file here.</p>}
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
