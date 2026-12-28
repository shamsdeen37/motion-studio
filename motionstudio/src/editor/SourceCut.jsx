import {useEffect,useMemo,useRef,useState} from 'react';
import {reversed} from '../audio/mix';
import {totalTime} from './sourceCuts';
import './sourceCut.css';

const stamp=t=>{const n=Math.round(t*100);return Math.floor(n/6000)+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0')};
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
function peaks(buffer,reverse){
    const samples=buffer.getChannelData(0), step=samples.length/420;
    return Array.from({length:420},(_,i)=>{
        const j=reverse?419-i:i;
        let v=0;
        for(let k=Math.floor(j*step);k<(j+1)*step;k+=Math.max(1,Math.floor(step/100))) v=Math.max(v,Math.abs(samples[k]||0));
        return Math.max(2,90*Math.sqrt(v));
    });
}
export default function SourceCut({adding=false,clip,buffer,duration,onApply,onCancel}){
    const marker=useRef(),frame=useRef(),dialog=useRef(),ctx=useRef(),sources=useRef([]),generation=useRef(0);
    const speed=clip.speed??1, full=buffer.duration, slot=Math.min(clip.end,duration)-clip.start;
    const [free,setFree]=useState(false);
    const room=free?Math.max(slot,full/speed):slot;
    const initial=Math.min(room,full/speed);
    const [parts,setParts]=useState(()=>[{offset:clamp(clip.offset??0,0,full-initial*speed),length:initial}]);
    const [index,select]=useState(0),[playing,play]=useState(false),[error,warn]=useState('');
    const bars=useMemo(()=>peaks(buffer,clip.reverse),[buffer,clip.reverse]);
    const current=parts[index], left=Math.max(0,room-totalTime(parts)), maxStart=Math.max(0,full-current.length*speed);
    function stop(){
        generation.current++;
        if(frame.current!=null)cancelAnimationFrame(frame.current);
        if(marker.current)marker.current.hidden=true;
        for(const s of sources.current){s.onended=null;s.stop();s.disconnect()}
        sources.current=[];play(false);
    }
    useEffect(()=>{
        const el=dialog.current;el.showModal();
        return ()=>{stop();ctx.current?.close();ctx.current=null;el.close()};
    },[]);
    async function listen(list){
        stop();if(playing)return;
        const ticket=generation.current;
        try{
            warn(''); window.dispatchEvent(new Event("preview-start"));const ac=ctx.current??=new AudioContext();
            await ac.resume();if(ticket!==generation.current)return;
            const buf=clip.reverse?reversed(ac,buffer):buffer;
            let when=ac.currentTime+.04;
            const starts=[];
            for(const p of list){
                const s=ac.createBufferSource();s.buffer=buf;s.playbackRate.value=speed;s.connect(ac.destination);
                starts.push(when);sources.current.push(s);s.start(when,p.offset,p.length*speed);when+=p.length;
            }
            sources.current.at(-1).onended=()=>{if(ticket===generation.current)stop()};
            function tick(){
                if(ticket!==generation.current||!marker.current)return;
                const t=ac.currentTime;
                const i=Math.max(0,starts.findLastIndex(x=>x<=t));
                marker.current.hidden=false;
                marker.current.style.left=(list[i].offset+Math.max(0,t-starts[i])*speed)/full*100+'%';
                frame.current=requestAnimationFrame(tick);
            }
            tick();play(true);
        }catch{stop();warn('Could not preview this audio. Try again.')}
    }
    function update(next,i=index){stop();setParts(next);select(i)}
    const edit=patch=>update(parts.map((p,i)=>i===index?{...p,...patch}:p));
    const move=n=>edit({offset:clamp(n,0,maxStart)});
    const [fraction,setFraction]=useState(.5);
    const out=current.offset+current.length*speed;
    const minLength=.05;
    function splitHere(){
        const first=clamp(current.length*fraction,minLength,current.length-minLength);
        const next=parts.slice();
        next.splice(index,1,{...current,length:first},{offset:current.offset+first*speed,length:current.length-first});
        update(next,index+1);setFraction(.5);
    }
    function add(){
        const next=parts.slice(),at=index+1;
        if(left>=.05) next.splice(at,0,{offset:0,length:Math.min(left,full/speed)});
        else{
            const half=current.length/2;
            next[index]={...current,length:half};
            next.splice(at,0,{offset:current.offset+half*speed,length:half});
        }
        update(next,at);
    }
    return <dialog className="ms-source" ref={dialog} aria-label="Cut full track" onCancel={e=>{e.preventDefault();onCancel()}}>
        <header><button onClick={onCancel}>Cancel</button><strong>Cut track</strong>
            <button className="save" onClick={()=>{stop();free?onApply(parts,true):onApply(parts)}}>{adding?'Add cuts':'Apply'}</button></header>
        <section>
            <h3>{clip.name||'Soundtrack'}</h3>
            <p>Full track · {stamp(full)} {clip.reverse?' · reversed':''} · {speed}×</p>
            {!adding&&full/speed>slot&&<label><input type="checkbox" style={{display:'inline',width:18,height:18,verticalAlign:'middle'}} checked={free} disabled={totalTime(parts)>slot+.000001} onChange={e=>setFree(e.target.checked)}/> Allow longer cuts</label>}
            {free&&<p>Longer cuts can overlap the next clip. Export stops at the video end.</p>}
            <div className="ticks">{[0,.25,.5,.75,1].map(f=><span key={f}>{stamp(full*f).slice(0,-3)}</span>)}</div>
            <div className="strip">
                <svg viewBox="0 0 420 100" preserveAspectRatio="none" aria-hidden="true">
                    {bars.map((h,i)=><path key={i} stroke="currentColor" strokeWidth=".68" d={`M${i+.5} ${50-h/2}v${h}`}/>)}
                </svg>
                {parts.map((p,i)=><i key={i} className={index===i?'active':''} style={{left:p.offset/full*100+'%',width:p.length*speed/full*100+'%'}}/>)}
                <span hidden ref={marker} className="needle"/>
                <input type="range" aria-label="Source position" min="0" max={maxStart} step=".01" value={current.offset} onChange={e=>move(+e.target.value)}/>
            </div>
            <div className="bounds">
                <label>In · {stamp(current.offset)}
                    <input aria-label="Trim start" type="range" min={Math.max(0,current.offset-left*speed)} max={Math.max(0,out-.05*speed)} step=".01" value={current.offset} onChange={e=>{const offset=+e.target.value;edit({offset,length:(out-offset)/speed})}}/></label>
                <label>Out · {stamp(out)}
                    <input aria-label="Trim end" type="range" min={current.offset+.05*speed} max={Math.min(full,out+left*speed)} step=".01" value={out} onChange={e=>edit({length:(+e.target.value-current.offset)/speed})}/></label>
            </div>
            <p>Trim either edge or drag the waveform to move the selected part.</p>
            <div className="line"><button onClick={()=>move(current.offset-.1)}>−0.1s</button>
                <b>{stamp(current.offset)} – {stamp(current.offset+current.length*speed)}</b>
                <button onClick={()=>move(current.offset+.1)}>+0.1s</button></div>
            <label>Part length · {current.length.toFixed(2)}s
                <input type="range" min=".05" max={Math.min(current.length+left,(full-current.offset)/speed)} step=".01" value={current.length} onChange={e=>edit({length:+e.target.value})}/></label>
            <div className="line">
                <button onClick={()=>listen([current])}>{playing?'Stop':'Play part'}</button>
                <button disabled={playing} onClick={()=>listen([{offset:current.offset,length:(full-current.offset)/speed}])}>Play from here</button>
                <button disabled={playing} onClick={()=>listen(parts)}>Play sequence</button>
            </div>
            <p>Source preview without mix effects</p>
            <h4>Sequence · {totalTime(parts).toFixed(2)} / {room.toFixed(2)}s</h4>
            <div className="assembly">{parts.map((p,i)=><button key={i} aria-label={'Select part '+(i+1)} aria-pressed={index===i} style={{width:(100*p.length/room)+'%'}} onClick={()=>update(parts,i)}>{i+1}</button>)}</div>
            <div className="ticks"><span>{stamp(clip.start)}</span><span>{stamp(clip.start+room)}</span></div>
            {current.length>=.1&&<label>Split at {stamp(current.offset+clamp(current.length*fraction,.05,current.length-.05)*speed)}
                <input type="range" aria-label="Split position" min={.05/current.length} max={1-.05/current.length} step="any" value={fraction} onChange={e=>setFraction(+e.target.value)}/>
                <button onClick={splitHere}>Split here</button></label>}
            <div className="cuts">{parts.map((p,i)=><button key={i} aria-pressed={index===i} onClick={()=>update(parts,i)}>{i+1} · {stamp(p.offset)} · {p.length.toFixed(2)}s</button>)}</div>
            <div className="line"><button disabled={left<.05&&current.length<.1} onClick={add}>{left>=.05?'+ Add part':'Split part in half'}</button>
                <button disabled={parts.length===1} onClick={()=>update(parts.filter((_,i)=>i!==index),Math.max(0,index-1))}>Remove part</button></div>
            {adding?<p>Adds these parts in order. Export stops at the end of the video.</p>:<p>Apply replaces only the selected clip at {stamp(clip.start)}. {slot-totalTime(parts)>.005?`Leaves ${(slot-totalTime(parts)).toFixed(2)}s empty on this track.`:'Other clips stay in place.'}</p>}
            {error&&<p role="alert">{error}</p>}
        </section>
    </dialog>;
}
