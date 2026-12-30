import useBack from '../hooks/useBack';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Film, Music } from 'lucide-react';
import { AUDIO_EXT, VIDEO_EXT } from '../audio/extract';
import MusicLibrary from './MusicLibrary';
import { useStagedAudio } from './AudioPick';
import AddingImages, { FillRest } from '../components/AddingImages';
import './EntryGate.css';

const accept = (kind, exts) => [`${kind}/*`, ...exts.map(e => '.' + e)].join(',');

/** template.reel = "https://…" or { url, title } */
export function reelOf(reel) {
    const url = String(reel?.url ?? reel ?? '');
    let parsed;try{parsed=new URL(url)}catch{return null};if(parsed.protocol!=='https:'||parsed.username||parsed.password)return null;
    const host=parsed.hostname.toLowerCase(), ig=['instagram.com','www.instagram.com'].includes(host)?parsed.pathname.match(/^\/(?:reels?|p)\/([\w-]+)/):null;
    const yt=['youtube.com','www.youtube.com','m.youtube.com','youtu.be'].includes(host)?url.match(/(?:youtu\.be\/|shorts\/|[?&]v=)([\w-]{11})/):null;
    const video = /\.(mp4|webm|mov)(\?|$)/i.test(url) || url.includes('/video/upload/');
    const frame = ig ? `https://www.instagram.com/reel/${ig[1]}/embed` : yt ? `https://www.youtube.com/embed/${yt[1]}` : null;
    return { url, title: reel?.title, video, frame };
}

/** step 'photos' cannot be closed (only left, via the back link); step 'reel' can. */
export default function EntryGate({ step, name, template, slots, adding, onFillRest, cutTotal, cutDone, cutLabel, reel, music, status, items, onPick, onImport, onClose }) {
    const ref = useRef(null), audio = useRef(null), video = useRef(null);
    const [busy, setBusy] = useState(false);
    const open = () => { const d = ref.current; if (d && !d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); } };
    useEffect(open, []);
    const navigate = useNavigate();
    const leave = () => (window.history.length > 1 ? navigate(-1) : navigate('/explore'));
    useBack(step !== 'photos', onClose);
    const filled = items.filter(s => s.filled).length,
        advised = items.flatMap((s, i) => (s.note ? [i + 1] : [])), cutting = filled === slots.length && cutDone < cutTotal;
    const r = reelOf(reel);
    const [choose, staged] = useStagedAudio(async (file,track,cut) => { setBusy(true); try { return await onImport(file,track,cut); } finally { setBusy(false); } });
    const pickMusic = (e) => { const file = e.target.files[0]; e.target.value = ''; if (file) choose(file); };
    return (<dialog ref={ref} className="gate" aria-label={step === 'photos' ? 'Add your photos' : 'Reference reel and music'}
        onKeyDown={e => e.stopPropagation()}
        onCancel={e => { e.preventDefault(); if (step !== 'photos') onClose(); else leave(); }} // phone Back arrives here too
        onClose={() => (step === 'photos' ? open() : onClose())}>
      {step === 'photos' ? <>
        <h2>Add {slots.length} photo{slots.length > 1 ? 's' : ''} or video{slots.length > 1 ? 's' : ''}</h2>
        <p>{name} needs your photos or videos to play. You can choose several at once.</p>
        <div className="gate-slots">{slots.map((s, i) => (
          <button key={i} onClick={() => onPick(i)} disabled={cutting || !!adding} aria-label={`Spot ${i + 1}`}>
            {items[i].filled && items[i].thumb ? <img src={items[i].thumb} alt=""/> : i + 1}
          </button>))}</div>
        {advised.length > 0 && <p>Spot{advised.length > 1 ? 's' : ''} {advised.join(', ')}: video recommended for a better edit, but you can also use an image.</p>}
        <AddingImages adding={adding}/>
        {!adding && <FillRest have={filled} missing={slots.length - filled} onFill={onFillRest}/>}
        {status && <p role="status">{status}</p>}
        {cutting ? <div className="gate-load" role="status"><span className="cut-spin"/>
            <span>Removing backgrounds: {cutDone} of {cutTotal} done{cutLabel ? ` (${cutLabel})` : ''}</span>
            <progress max={cutTotal} value={cutDone}/></div>
          : <button className="btn" disabled={!!adding} onClick={() => onPick(filled < slots.length ? items.findIndex(s => !s.filled) : 0)}>Choose photos and videos ({filled}/{slots.length})</button>}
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
        {staged}
        <MusicLibrary onPick={onImport} disabled={busy} template={template} limit={3} title="Or use royalty-free music"/>
        {status && <p role="status">{status}</p>}
        <button className="btn" disabled={busy} onClick={onClose}>{music ? 'Start editing' : 'Skip music'}</button>
      </>}
    </dialog>);
}
