import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Film, Music } from 'lucide-react';
import { AUDIO_EXT, VIDEO_EXT } from '../audio/extract';
import { IMAGE_ACCEPT, VIDEO_ACCEPT } from '../media/formats';
import MusicLibrary from './MusicLibrary';
import AddingImages, { FillRest } from '../components/AddingImages';
import './EntryGate.css';

const accept = (kind, exts) => [`${kind}/*`, ...exts.map(e => '.' + e)].join(',');

/** template.reel = "https://…" or { url, title } */
export function reelOf(reel) {
    const url = String(reel?.url ?? reel ?? '');
    if (!url.startsWith('https://')) return null;
    const ig = url.match(/instagram\.com\/(?:reels?|p)\/([\w-]+)/), yt = url.match(/(?:youtu\.be\/|shorts\/|[?&]v=)([\w-]{11})/);
    const video = /\.(mp4|webm|mov)(\?|$)/i.test(url) || url.includes('/video/upload/');
    const frame = ig ? `https://www.instagram.com/reel/${ig[1]}/embed` : yt ? `https://www.youtube.com/embed/${yt[1]}` : null;
    return { url, title: reel?.title, video, frame };
}

/** step 'photos' cannot be closed (only left, via the back link); step 'reel' can. */
export default function EntryGate({ step, name, template, slots, adding, onFillRest, cutTotal, cutDone, cutLabel, reel, music, status, items, onPhoto, onVideo, onPick, onImport, onClose }) {
    const ref = useRef(null), audio = useRef(null), video = useRef(null);
    const [busy, setBusy] = useState(false);
    const open = () => { const d = ref.current; if (d && !d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); } };
    useEffect(open, []);
    const filled = items.filter(s => s.filled).length, cutting = filled === slots.length && cutDone < cutTotal;
    const r = reelOf(reel);
    const pickMusic = async (e) => {
        const file = e.target.files[0]; e.target.value = '';
        if (!file) return;
        setBusy(true);
        try { await onImport(file); } finally { setBusy(false); }
    };
    return (<dialog ref={ref} className="gate" aria-label={step === 'photos' ? 'Add your photos' : 'Reference reel and music'}
        onKeyDown={e => e.stopPropagation()}
        onCancel={e => { e.preventDefault(); if (step !== 'photos') onClose(); }}
        onClose={() => (step === 'photos' ? open() : onClose())}>
      {step === 'photos' ? <>
        <h2>Add your photos and videos</h2>
        <p>{name} has {items.length} spot{items.length > 1 ? 's' : ''} to fill.</p>
        {['Video recommended', 'Video needed', ''].map(note => {
            const group = items.map((s, i) => [s, i]).filter(([s]) => (s.note ?? '') === note);
            if (!group.length) return null;
            return (<div key={note}>
                {note ? <h3>{note}{note === 'Video recommended' && <small> (you can upload a photo instead)</small>}</h3>
                    : items.some(s => s.note) && <h3>Photos or videos</h3>}
                <div className="gate-areas">{group.map(([s, i]) => (<div key={i}>
                    <span className="gate-thumb">{s.filled && s.thumb ? <img src={s.thumb} alt=""/> : i + 1}</span>
                    {[s.canVideo && ['Video', VIDEO_ACCEPT, onVideo], s.canPhoto && ['Photo', IMAGE_ACCEPT, onPhoto]].filter(Boolean)
                        .sort((a, b) => (s.note ? 0 : a[0].localeCompare(b[0])))
                        .map(([text, types, run]) => <label key={text} className="btn ghost sm">{text}
                            <input type="file" hidden accept={types} disabled={cutting || !!adding} onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) run(i, f); }}/></label>)}
                </div>))}</div>
            </div>);
        })}
        <AddingImages adding={adding}/>
        {!adding && <FillRest have={filled} missing={slots.length - filled} onFill={onFillRest}/>}
        {status && <p role="status">{status}</p>}
        {cutting ? <div className="gate-load" role="status"><span className="cut-spin"/>
            <span>Removing backgrounds: {cutDone} of {cutTotal} done{cutLabel ? ` (${cutLabel})` : ''}</span>
            <progress max={cutTotal} value={cutDone}/></div>
          : <button className="btn" disabled={!!adding} onClick={() => onPick(filled < slots.length ? slots.findIndex(s => !s || s.demo) : 0)}>Choose photos ({filled}/{slots.length})</button>}
        <Link to="/explore" className="gate-back">Back to templates</Link>
      </> : <>
        <button className="gate-x" onClick={onClose} aria-label="Close">×</button>
        {r && <>
          <h2>{r.title ?? 'Your video can look like this'}</h2>
          {r.video ? <video src={r.url} controls playsInline/> : r.frame ? <iframe src={r.frame} title="Reference reel" allow="autoplay; encrypted-media" allowFullScreen/> : null}
          <a href={r.url} target="_blank" rel="noreferrer" className="gate-back">Open video</a>
        </>}
        <h3>{r ? 'Want the same song?' : 'Add music'}</h3>
        {r && <p>Open the video, download its music or the video, then upload that file here.</p>}
        <div className="gate-row">
          <button className="btn ghost" disabled={busy} onClick={() => audio.current.click()}><Music size={16}/> From audio file</button>
          <button className="btn ghost" disabled={busy} onClick={() => video.current.click()}><Film size={16}/> From a video</button>
        </div>
        <input ref={audio} type="file" hidden accept={accept('audio', AUDIO_EXT)} onChange={pickMusic}/>
        <input ref={video} type="file" hidden accept={accept('video', VIDEO_EXT)} onChange={pickMusic}/>
        <MusicLibrary onPick={onImport} disabled={busy} template={template} limit={3} title="Or use royalty-free music"/>
        {status && <p role="status">{status}</p>}
        <button className="btn" disabled={busy} onClick={onClose}>{music ? 'Start editing' : 'Skip music'}</button>
      </>}
    </dialog>);
}
