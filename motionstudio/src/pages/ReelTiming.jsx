import {useRef,useState} from 'react';
import {listMusic,musicUrl} from '../audio/library';

export function cue(template,track,hit,cut){
    const duration=Number(template.duration);
    const offset=Math.round((hit-cut)*1000)/1000;
    if(!track || !/^[a-z0-9_-]{1,100}$/i.test(track.id)) throw Error('Choose a library track.');
    if(![duration,hit,cut,track.duration].every(Number.isFinite)||duration<=0||cut<0||cut>=duration||hit<0||hit>=track.duration) throw Error('Check both timing marks.');
    if(offset<0) throw Error('Choose a later sound or an earlier cut.');
    if(offset+duration>track.duration+0.000001) throw Error('Too little music remains. Choose a longer track or move the start earlier.');
    const clips=template.audioClips??[];
    const music=clips.filter(c=>String(c.id).startsWith('music'));
    if(clips.some(c=>String(c.src).startsWith('lib:')&&!music.includes(c))||template.audio||music.length>1||music.some(c=>c.speed && c.speed!==1)) throw Error('Use the timeline to edit this custom mix.');
    return [...clips.filter(c=>!music.includes(c)),{
        id:'music_reel',src:'lib:'+track.id,name:track.name,start:0,end:duration,
        fileDuration:track.duration,offset,volume:music[0]?.volume??1,fadeIn:0,fadeOut:0
    }];
}

export default function ReelTiming({template,edit}){
    const player=useRef(null);
    const [tracks,setTracks]=useState([]),[status,setStatus]=useState('');
    const [id,select]=useState(''),[hit,setHit]=useState('0'),[cut,setCut]=useState('0');
    const [rights,confirm]=useState(false);
    const track=tracks.find(t=>t.id===id);
    const clips=Array.isArray(template.audioClips)?template.audioClips:[];
    const marks=[...new Set([0,...(Array.isArray(template.imageLayers)?template.imageLayers:[]).map(l=>l?.start),
        ...(Array.isArray(template.beats)?template.beats:[])].filter(t=>Number.isFinite(t)&&t>=0&&t<template.duration))].sort((a,b)=>a-b);
    let next,warning;
    try{next=cue(template,track,hit===''?NaN:Number(hit),Number(cut))}catch(e){warning=e.message}
    const offset=next?.at(-1).offset;
    async function load(){
        setStatus('Loading tracks…');
        try{
            const songs=(await listMusic()).filter(t=>t.kind!=='sfx');
            setTracks(songs);setStatus(songs.length?'':'No tracks found.');
        }catch{setStatus('Library unavailable. Retry when connected.')}
    }
    return <details onToggle={e=>{if(!e.currentTarget.open)player.current?.pause()}}>
      <summary style={{cursor:'pointer',padding:'12px 0'}}>Music & reel timing · {template.duration}s</summary>
      <div style={{display:'grid',gap:10,minWidth:0,gridTemplateColumns:'minmax(0,1fr)',overflowWrap:'anywhere'}}>
        <small>{template.reel?.url||typeof template.reel==='string'&&template.reel?'Reference linked':'No reference link'} · {marks.length} timing marks</small>
        {clips.map((c,i)=><small key={i}>{c?.name || c?.src} · {c?.start}s–{c?.end}s · source +{c?.offset??0}s</small>)}
        {!tracks.length&&<button type="button" className="btn ghost" onClick={load}>Load library tracks</button>}
        <span role="status">{status}</span>
        {!!tracks.length&&<select className="in" aria-label="Library track" value={id} onChange={e=>{select(e.target.value);setHit('0');confirm(false);setStatus('')}}>
          <option value="">Choose music</option>
          {tracks.map(t=><option key={t.id} value={t.id}>{t.name} · {t.duration}s · {t.id}</option>)}
        </select>}
        {track&&<>
          <audio key={id} style={{width:'100%'}} ref={player} controls preload="metadata" src={musicUrl(track)} onError={()=>setStatus('Preview unavailable. Verify the track before saving.')}/>
          <button type="button" className="btn ghost" onClick={()=>{player.current.pause();setHit(player.current.currentTime.toFixed(3))}}>Mark current sound</button>
          <label>Sound in song (seconds)<input className="in" type="number" min="0" step="0.001" value={hit} onChange={e=>setHit(e.target.value)}/></label>
          <label>Match to cut or beat<select className="in" value={cut} onChange={e=>setCut(e.target.value)}>{marks.map(m=><option key={m} value={m}>{m}s</option>)}</select></label>
          {warning?<small role="alert">{warning}</small>:<>
            <small>Use {offset.toFixed(3)}s to {(offset+Number(template.duration)).toFixed(3)}s. Replaces the main song and its fades. Other clips stay in the mix.</small>
            <button type="button" className="btn ghost" onClick={()=>{const a=player.current;a.currentTime=offset;a.play().catch(()=>setStatus('Use the player to preview.'))}}>Listen from start point</button>
            <label><input type="checkbox" checked={rights} onChange={e=>confirm(e.target.checked)}/> I have permission to distribute this music in templates and exports.</label>
            <button type="button" disabled={!rights} className="btn primary" onClick={()=>{player.current.pause();edit(o=>{o.audioClips=next});select('');confirm(false);setStatus('Timing applied to form. Preview and save to keep it.')}}>Apply timing to form</button>
          </>}
        </>}
      </div>
    </details>;
}
