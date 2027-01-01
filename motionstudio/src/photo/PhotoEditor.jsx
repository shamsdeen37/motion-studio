import {countSite} from '../hooks/audience';
import '../fonts.js';
import Loader from '../components/Loader';
import { photoLimit } from '../media/formats';
import { isPhone } from '../media/device';
import StickerSheet from '../editor/StickerSheet';
import Previews,{PhotoSource} from './Previews';
import {Collage,Selective} from './Tools';
import {getPhoto,ordered,inside} from './layout';
import Gallery from './Gallery';
import {ArrowLeft as GoBack,Undo2 as UndoPhoto,Redo2 as RedoPhoto,Download as SavePhoto} from 'lucide-react';
import useBack from '../hooks/useBack';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { loadAudio as loadFile, saveAudio as saveFile } from '../audio/store';
import { journalKey, loadSaved, putProject } from '../editor/projects';
import { clone, initialState, pushState, redoState, undoState } from '../editor/history';
import { downloadBlob } from '../audio/extract';
import { draw, FRESH, turned } from './render';
import { BLENDS, GRADIENTS, LOOK_STYLES, LOOK_VARIANTS } from './presets';
import { toSource } from './edit';
import { BANDS, CURVE_POINTS, CURVES, FRAMES } from './pro';
import { removeBg } from '../editor/bgRemoval';
import { IMAGE_ACCEPT, toUsableImage } from '../media/formats';
import Templates from './Templates';
import { EFFECTS, LIGHT } from './tone';
import { Check, Contrast, Crop, Droplets, Frame, Layers, LayoutGrid, LayoutTemplate, Paintbrush, Pipette, Scissors, SlidersHorizontal, Smile, Sparkles, Spline, Sun, Type, Wand2 } from 'lucide-react';
import './photo.css';

const TABS = ['Art', 'Collage', 'Colour', 'Templates', 'Crop', 'Cut out', 'Brush', 'Layers', 'Enhance', 'Light', 'Effects', 'Looks', 'Gradients', 'Adjust', 'Curves', 'Colour mix', 'Frames', 'Text', 'Stickers'];
const ICONS = { Colour: Pipette, Art: Sparkles, Templates: LayoutTemplate, Crop, 'Cut out': Scissors, Brush: Paintbrush, Layers, Enhance: Wand2, Light: Sun, Effects: Sparkles, Looks: Contrast, Gradients: Droplets, Adjust: SlidersHorizontal, Curves: Spline, 'Colour mix': Pipette, Frames: Frame, Collage: LayoutGrid, Text: Type, Stickers: Smile };
const RATIOS = [['Full', 0], ['1:1', 1], ['4:5', 4 / 5], ['9:16', 9 / 16], ['16:9', 16 / 9]];

export default function PhotoEditor() {
    const { pid } = useParams();
    const [data, setData] = useState(null);
    const [step, setStep] = useState('Opening photo…');
    useEffect(() => {
        let on = true;
        const opened = [];
        const release = () => opened.splice(0).forEach(b => b.close?.());
        (async () => {
            const { rec, project } = await loadSaved(pid);
            if (!rec || !on) throw Error();
            const refs = rec.files.images, layers = refs.slice(2), total = 1 + layers.length;
            const read = async (key, optional = false) => {
                const f = await loadFile(key);
                if (!f && optional) return null;
                if (!on || !f) throw Error();
                const bitmap = await createImageBitmap(f);
                if (!on) { bitmap.close(); throw Error(); }
                opened.push(bitmap);
                return bitmap;
            };
            const file = await loadFile(refs[0].key);
            if (!file || !on) throw Error();
            const bmp = await createImageBitmap(file, {imageOrientation:'from-image'});
            opened.push(bmp);
            if (!on) throw Error();
            const mask = await read(rec.id+':mask', true), images = {};
            for (const {key} of layers) {
                if (!on) throw Error();
                setStep('Opening photo ' + (Object.keys(images).length+2) + ' of ' + total);
                images[key] = await read(key);
            }
            if (on) setData({pid,rec,project,bmp,file,start:{mask,images}});
        })().catch(() => { release(); if(on)setData({pid,missing:true}); });
        return () => { on = false; release(); };
    }, [pid]);
    if (data?.pid !== pid) return <Loader text={step}/>;
    if (data.missing) return <div className="wrap"><p>Could not open all project photos. Check local storage and reopen the project in the original browser.</p><Link to="/photo" className="btn">My photos</Link></div>;
    return <Inner key={pid} {...data}/>;
}

function Inner({ rec, project, bmp, file, start }) {
    const [photoSize,sizePhoto]=useState(0);
    const [assets, setAssets] = useState(start), [busy, setBusy] = useState(''), [brush, setBrush] = useState({ mode: 'heal', size: 4, color: '#ff3b6b' }), [line, setLine] = useState('');
    const extra = useRef(rec.files.images.slice(2).map(x => x.key));
    const [h, setH] = useState(() => initialState(project));
    const s = h.present, cur = useRef(h), cv = useRef(null), drag = useRef(null), merging = useRef(false);
    const [tab, setTab] = useState(project.collage?'Collage':'Art'), [compare, setCompare] = useState(false), [split, setSplit] = useState(50), old = useRef(null), [sel, setSel] = useState(null), [text, setText] = useState(''), [saved, setSaved] = useState('Saved on this device');
    const [style, setStyle] = useState('Natural'), copy = useRef(null);
    useBack(!!sel, () => setSel(null));
    useBack(compare, () => setCompare(false));
    const slide = (label, value, apply, min = -100, max = 100, step = 1) => <label key={label}>{label}<input type="range" min={min} max={max} step={step} value={value} onPointerDown={() => { merging.current = 'armed'; }} onPointerUp={end} onChange={e => (previewTab?tryPhoto:commit)(d => apply(d, +e.target.value))}/></label>;
    const [band, setBand] = useState('red');
    const [draft,trial]=useState(null);
    useEffect(()=>trial(null),[tab,s]);
    const display=draft?{...s,...draft}:s;
    const previewTab=['Effects','Looks','Templates','Gradients','Enhance','Frames','Curves','Light','Adjust'].includes(tab);
    const [choice,pickChoice]=useState('');
    useEffect(()=>{if(!draft)pickChoice('')},[draft]);
    const preview=(patch,name)=>{pickChoice(name);trial(patch)};
    const patchTone=(values)=>({tone:{...s.tone,...values}});
    const cropFor=r=>{
        const [W,H]=turned(bmp,s),w=!r?1:Math.min(1,H*r/W),h=!r?1:Math.min(1,W/r/H);
        return {x:(1-w)/2,y:(1-h)/2,w,h}
    };
    function tryPhoto(edit){
        const next=clone(display);
        if(tab==='Effects')next.tone={...s.tone};
        edit(next);trial(next);
    }
    const cropping = tab === 'Crop', t = s.texts.find(x => x.id === sel);

    const set = (n) => { cur.current = n; setH(n); };
    // everything between pointer down and up (a drag, a slider) is one undo step
    const commit = (fn) => { const d = clone(cur.current.present); fn(d); set(pushState(cur.current, d, merging.current === true)); if (drag.current || merging.current === 'armed') merging.current = true; };
    const begin = () => { merging.current = false; drag.current ??= {}; };
    const end = () => { merging.current = false; drag.current = null; };

    useEffect(() => { const el = cv.current; draw(el, bmp, display, 1200, cropping, 1, assets); el.style.setProperty('--r', el.width / el.height); }, [bmp, display, cropping, assets]); // --r lets CSS fit it to the window
    const before = () => ({ ...FRESH, rot: s.rot, flip: s.flip, crop: s.crop });
    useEffect(() => { if (old.current) draw(old.current, bmp, before(), 1200); }, [bmp, s.rot, s.flip, s.crop, compare, cropping]); // eslint-disable-line react-hooks/exhaustive-deps
    function saveBoth() {
        const a = document.createElement('canvas'), b = document.createElement('canvas'), out = document.createElement('canvas');
        draw(a, bmp, before(), 2048); draw(b, bmp, s, 2048, false, 1, assets);
        const bw = Math.round((b.width * a.height) / b.height), gap = 12;
        out.width = a.width + gap + bw; out.height = a.height;
        const c = out.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, out.width, out.height);
        c.drawImage(a, 0, 0); c.drawImage(b, a.width + gap, 0, bw, a.height);
        out.toBlob(x => x && downloadBlob(x, `${rec.name}-before-after.jpg`), 'image/jpeg', 0.92);
    }
    const first = useRef(true);
    useEffect(() => { // save on every change
        if (first.current && s === project) return;
        first.current = false;
        const updated = Date.now();
        try { localStorage.setItem(journalKey(rec.id), JSON.stringify({ updated, project: s })); } catch { /* IndexedDB still saves */ }
        const key = `${rec.id}:edited`;
        clearTimeout(copy.current); // keep a finished copy of the edited photo, once changes pause
        copy.current = setTimeout(() => { const out = document.createElement('canvas'); draw(out, bmp, s, isPhone ? 1920 : 4096, false, s.hd ? 2 : 1, assets); out.toBlob(async b => { out.width = out.height = 0; if (!b || !(await saveFile(key, b))) setSaved('Edited copy not saved: storage is full or blocked'); }, s.bgRemoved || s.strokes?.some(x => x.mode === 'erase') ? 'image/png' : 'image/jpeg', 0.92); }, 900);
        putProject({ ...rec, updated, edited: true, project: s, files: { ...rec.files, images: [rec.files.images[0], { key }, ...extra.current.map(k => ({ key: k }))] } }).then(() => setSaved('Saved on this device'), () => setSaved('Not saved: browser storage is full or blocked'));
        return () => clearTimeout(copy.current);
    }, [s]); // eslint-disable-line react-hooks/exhaustive-deps

    const point = (e) => { const r = cv.current.getBoundingClientRect(), c = (v) => Math.min(1, Math.max(0, v)); return [c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)]; };
    function down(e) {
        begin(); e.currentTarget.setPointerCapture(e.pointerId);
        const [x, y] = point(e);
        if (cropping) { drag.current = { x, y }; return; }
        if (tab === 'Brush') { drag.current = { pts: [[x, y]] }; setLine(`${x * 100},${y * 100}`); return; }
        const free=s.collage==='Free layout';
        const layer=(free?ordered(s):s.collage?[]:[...(s.layers||[])]).reverse().find(i=>inside(i,x,y,cv.current.width,cv.current.height,i.id==='primary'?cv.current:assets.images[i.key]));
        const hit = [...s.texts].reverse().find(i => Math.abs(i.x - x) < 0.2 && Math.abs(i.y - y) < 0.08);
        const found = hit ?? layer; setSel(found?.id ?? null); drag.current = { id: found?.id, dx:x-(found?.x??x), dy:y-(found?.y??y) };
    }
    function move(e) {
        const g = drag.current; if (!g || !e.buttons) return;
        const [x, y] = point(e);
        if (g.pts) {
            const [px, py] = g.pts[g.pts.length - 1];
            if (Math.hypot(x - px, y - py) > brush.size / 300) { g.pts.push([x, y]); setLine(g.pts.map(([a, b]) => `${a * 100},${b * 100}`).join(' ')); }
        } else if (cropping) {
            const w = Math.abs(x - g.x), hh = Math.abs(y - g.y);
            if (w > 0.03 && hh > 0.03) commit(d => { d.crop = { x: Math.min(x, g.x), y: Math.min(y, g.y), w, h: hh }; });
        } else if (g.id) commit(d => { const obj=d.texts.find(t=>t.id===g.id)||getPhoto(d,g.id);
            if(obj)Object.assign(obj,{x:Math.max(0,Math.min(1,x-g.dx)),y:Math.max(0,Math.min(1,y-g.dy))}); });
    }
    function up() {
        const pts = drag.current?.pts; end(); setLine('');
        if (pts) commit(d => { (d.strokes ??= []).push({ ...brush, pts: pts.map(([x, y]) => toSource(x, y, bmp, d)) }); });
    }
    async function cutOut(remove=true) {
        try {
            if (!assets.mask) {
                setBusy('Removing background…');
                const png = await removeBg(file, p => setBusy(`Removing background ${p.pct}%`));
                if(!(await saveFile(`${rec.id}:mask`, png)))throw Error('storage');
                extra.current.push(`${rec.id}:mask`);
                const mask = await createImageBitmap(png);
                setAssets(a => ({ ...a, mask }));
            }
            commit(d => { if(remove)d.bgRemoved = true;d.hasMask=true; }); setBusy('');
        } catch { setBusy('Background removal failed. Try again.'); }
    }
    async function addPhotos(files,collage=false){
        if(!files.length)return;
        const added=[],images={};let failed=0;
        setBusy('Opening photos…');
        let position = 0;
        for(const picked of files){
            setBusy('Opening photo ' + (++position) + ' of ' + files.length);
            await new Promise(resolve => setTimeout(resolve, 16));
            try{
                const img=await toUsableImage(picked, photoLimit(1 + extra.current.length + files.length - added.length)),bitmap=await createImageBitmap(img);
                const id=crypto.randomUUID(),key=rec.id+':layer:'+id;
                if(!(await saveFile(key,img))){bitmap.close();throw Error('storage')}
                extra.current.push(key);images[key]=bitmap;
                const i=(s.layers?.length||0)+added.length;
                added.push({id,key,x:.28+((i+1)%3)*.22,y:.28+((i+1)%4)*.14,size:46,angle:0,opacity:100,blend:'source-over'});
            }catch{failed++}
        }
        if(added.length){
            setAssets(a=>({...a,images:{...a.images,...images}}));
            commit(d=>{(d.layers??=[]).push(...added);if(collage&&!d.collage)d.collage='Auto grid'});
            setSel(added.at(-1).id)
        }
        setBusy(failed?failed+' files failed. Check file format and browser storage.':'');
    }
    const layer = s.layers?.find(x => x.id === sel), inLayer = (d) => d.layers.find(i => i.id === sel);
    async function insertSticker(item){
        if(item.emoji){add(item.emoji,true);return}
        const id=crypto.randomUUID(),key=rec.id+':sticker:'+id;
        const blob=new Blob([Uint8Array.from(atob(item.src.split(',')[1]),c=>c.charCodeAt(0))],{type:'image/png'});
        if(!(await saveFile(key,blob)))throw Error('Storage full');
        extra.current.push(key);
        setAssets(a=>({...a,images:{...a.images,[key]:item.image}}));
        commit(d=>d.texts.push({id,key,aspect:item.aspect,text:item.name,sticker:true,x:.5,y:.5,size:item.aspect<1?55:25}));
        setSel(id);
    }
    const add = (value, sticker) => { if (!value.trim()) return; const id = Date.now().toString(36); commit(d => { d.texts.push({ id, text: value.trim(), sticker, x: 0.5, y: 0.5, size: sticker ? 20 : 10, color: '#ffffff' }); }); setSel(id); setText(''); };
    const turn = (fn) => commit(d => { fn(d); d.crop = FRESH.crop; });
    function save(type) {
        const out = document.createElement('canvas');
        draw(out, bmp, s, photoSize||4096, false, photoSize?Infinity:(s.hd ? 2 : 1), assets);
        if (type === 'jpeg') { const c = out.getContext('2d'); c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#fff'; c.fillRect(0, 0, out.width, out.height); }
        out.toBlob(b => { out.width = out.height = 0; if (!b) return setBusy("Unable to save the photo. Try a smaller canvas."); downloadBlob(b, `${rec.name}.${type === 'jpeg' ? 'jpg' : 'png'}`); countSite('photo'); }, `image/${type}`, 0.96);
    }
    const c = s.crop;

    return (<div className="pe">
        {(busy.startsWith('Opening') || busy.startsWith('Removing')) ? <Loader text={busy}/> :
            busy && <button className="btn" role="alert" style={{position:'fixed',top:'15%',left:'5%',width:'90%',zIndex:300,whiteSpace:'normal'}} onClick={()=>setBusy('')}>{busy} · Dismiss</button>}
        <header>
            <Link to="/photo" className="btn ghost sm" aria-label="Back"><GoBack size={17}/><span>Back</span></Link><small>{saved}</small>
            <button className="btn ghost sm" aria-label="Undo" disabled={!h.past.length} onClick={() => set(undoState(cur.current))}><UndoPhoto size={17}/><span>Undo</span></button>
            <button className="btn ghost sm" aria-label="Redo" disabled={!h.future.length} onClick={() => set(redoState(cur.current))}><RedoPhoto size={17}/><span>Redo</span></button>
            <button className="btn ghost sm" onClick={() => setCompare(x => !x)} aria-pressed={compare}>Compare</button>
            <button className="btn ghost sm" disabled={!!draft} onClick={saveBoth}>Before + after</button>
            <select style={{flexShrink:0}} className="btn ghost sm" aria-label="Photo export long edge" value={photoSize} onChange={e=>sizePhoto(+e.target.value)}><option value="0">Auto size</option>{[720,1080,1920,2560,3840].map(n=><option key={n} value={n}>{n}px long edge</option>)}</select>
            <button className="btn sm" disabled={!!draft} onClick={() => save('jpeg')}><SavePhoto size={16}/>Save</button>
            <button className="btn sm" disabled={!!draft} onClick={() => save('png')}>PNG</button>
        </header>
        <main><div className="pe-pic" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <canvas ref={cv}/>
            {compare && !cropping && <><canvas ref={old} className="pe-before" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}/><svg viewBox="0 0 100 100" preserveAspectRatio="none"><line x1={split} x2={split} y1="0" y2="100" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke"/></svg></>}
            {line && <svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points={line}/></svg>}
            {cropping && <i style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` }}/>}
        </div></main>
        <footer>
            {compare && !cropping && <div className="pe-split">Before<input type="range" aria-label="Before and after divider" min={0} max={100} value={split} onChange={e => setSplit(+e.target.value)}/>After</div>}
            {(previewTab||tab==="Colour")&&draft&&<div className="trial"><b>Preview</b><button onClick={()=>trial(null)}>Cancel</button><button onClick={()=>{end();commit(d=>Object.assign(d,draft))}}>Apply</button></div>}
            {tab && <div className="pe-head"><b>{tab}</b><button aria-label="Done" onClick={() => setTab('')}><Check size={20}/></button></div>}
            {(tab || t || busy) && <div className="pe-tools"><PhotoSource.Provider value={{bmp,s,assets}}>
                {tab==='Art'&&<div style={{width:'100%',minWidth:0}}>
                <div className="trial">{draft?<><b>Preview</b><button onClick={()=>trial(null)}>Cancel</button><button onClick={()=>commit(d=>Object.assign(d,draft))}>Apply</button></>:<><b>Try a template</b>{s.art&&<button onClick={()=>commit(d=>{d.art=null})}>Remove</button>}</>}</div>
                <Gallery bmp={bmp} selected={display.art} choose={art=>trial({...draft,art,mix:draft?.mix??100})}/>
                {display.art&&[['mix','Strength',100],...(['0','1','2','4','7'].includes(display.art.split('-')[0])?[['focusX','Horizontal',50],['focusY','Vertical',44]]:[])].map(([key,label,n])=><label key={key}>{label}<input type="range" min="0" max="100" value={display[key]??n} onChange={e=>trial({...draft,art:display.art,[key]:+e.target.value})}/></label>)}</div>}
                {tab === 'Templates' && <><Templates bmp={bmp} s={display} commit={tryPhoto}/>{display.grade && slide('strength', display.grade.strength, (d, v) => { d.grade.strength = v; }, 0)}</>}
                {tab==='Effects'&&<Previews label="Effects" choose={preview} active={choice} options={EFFECTS.map(([k])=>[k,patchTone({[k]:k==='pixelate'?52:85})])}/>}
                {tab==='Light'&&<Previews label="Lighting" choose={preview} active={choice} options={[
                  ['Bright',patchTone({exposure:35,shadows:20})],['Low key',patchTone({exposure:-32,clarity:25})],['Recover',patchTone({highlights:-55,shadows:50})],['Crisp',patchTone({clarity:55,dehaze:25})],['Rich',patchTone({vibrance:50,dehaze:15})],['Soft light',patchTone({shadows:35,clarity:-45,highlights:-22})]
                ]}/>}
                {(tab === 'Light' || tab === 'Effects') && (tab === 'Light' ? LIGHT : EFFECTS).map(([k, min]) => slide(k, display.tone?.[k] ?? 0, (d, v) => { d.tone = { ...d.tone, [k]: v }; }, min))}
                {cropping && <><Previews label="Crop ratios" options={RATIOS.map(([n,r])=>[n,{crop:cropFor(r)}])} choose={patch=>commit(d=>Object.assign(d,patch))}/>
                    <button onClick={() => turn(d => { d.rot = (d.rot + (d.flip ? 3 : 1)) % 4; })}>Rotate</button>
                    <button onClick={() => turn(d => { d.flip = !d.flip; })}>Flip</button></>}
                {tab==='Enhance'&&<>
                <Previews label="Enhancement" active={choice} choose={preview} options={[
                 ['Detail boost',{enhance:true,sharpen:22,...patchTone({shadows:22,highlights:-18,vibrance:16,clarity:12,denoise:14})}],
                 ['Soft portrait',{smooth:16,sharpen:10,...patchTone({denoise:24,shadows:16,vibrance:8})}],
                 ['Upgrade quality',{enhance:true,hd:true,sharpen:35}],['Auto enhance',{enhance:true}],['Natural',{enhance:false,sharpen:0,smooth:0}],['Clean detail',{sharpen:24,...patchTone({denoise:34,clarity:20})}]
                ]}/>
                <button className={display.hd?'on':''} onClick={()=>tryPhoto(d=>{d.hd=!d.hd})}>2× size on save</button>
                {slide('sharpen',display.sharpen??0,(d,v)=>{d.sharpen=v},0)}
                {slide('smooth skin',display.smooth??0,(d,v)=>{d.smooth=v},0)}
                <button onClick={()=>preview({...clone(FRESH),crop:s.crop,rot:s.rot,flip:s.flip,texts:s.texts,strokes:s.strokes,layers:s.layers,bgRemoved:s.bgRemoved,bgColor:s.bgColor,hd:s.hd,frame:s.frame,collage:s.collage,colours:null},'Reset')}>Reset colours</button></>}
                {tab==='Looks'&&<>
                 <Previews label="Style" strip active={display.look?.split('/')[0]} options={LOOK_STYLES.map(n=>[n,{look:n+'/Original',filter:'none'}])} choose={(patch,name)=>{setStyle(name);preview(patch,name)}}/>
                 <Previews label="Variants" active={display.look?.split('/')[1]||'None'} choose={preview} options={[[ 'None',{look:null,filter:'none'}],...LOOK_VARIANTS.map(n=>[n,{look:style+'/'+n,filter:'none'}])]}/>
                 {display.look&&slide('strength',display.lookAmount??100,(d,v)=>{d.lookAmount=v},0)}</>}
                {tab==='Gradients'&&<>
                 {display.grad&&<><select aria-label="Blend" value={display.grad.blend} onChange={e=>tryPhoto(d=>{d.grad.blend=e.target.value})}>{BLENDS.map(x=><option key={x}>{x}</option>)}</select>
                 {slide('strength',display.grad.strength,(d,v)=>{d.grad.strength=v},0)}{slide('angle',display.grad.angle,(d,v)=>{d.grad.angle=v},0,360)}</>}
                 <Previews label="Gradients" active={display.grad?.name||'None'} choose={preview} options={[[ 'None',{grad:null}],...GRADIENTS.map(([name])=>[name,{grad:{blend:'soft-light',strength:70,angle:45,...display.grad,name}}])]}/></>}
                {tab==='Adjust'&&<><Previews label="Adjustments" choose={preview} active={choice} options={[
                ['Warm',{warmth:38}],['Cool',{warmth:-38}],['Matte',{fade:28,contrast:12}],['Punch',{saturation:35,contrast:22}],['Vignette',{vignette:65}],['Film',{grain:28,fade:12,warmth:16}]
                ]}/>{['brightness','contrast','saturation','warmth','tint','fade','vignette','grain'].map((k,i)=>slide(k,display[k]??0,(d,v)=>{d[k]=v},i<5?-100:0))}</>}
                {tab==='Curves'&&<><Previews label="Tone curves" active={choice} choose={preview} options={Object.entries(CURVES).map(([n,v])=>[n,{curve:[...v]}])}/>
                {CURVE_POINTS.map((n,i)=>slide(n,display.curve?.[i]??0,(d,v)=>{d.curve??=[0,0,0,0,0];d.curve[i]=v},-50,50))}</>}
                {tab === 'Colour mix' && <><select aria-label="Colour" value={band} onChange={e => setBand(e.target.value)}>{BANDS.map(([n]) => <option key={n}>{n}</option>)}</select>
                    {['hue', 'saturation', 'lightness'].map((n, i) => slide(`${band} ${n}`, s.hsl?.[band]?.[i] ?? 0, (d, v) => { d.hsl ??= {}; d.hsl[band] ??= [0, 0, 0]; d.hsl[band][i] = v; }))}</>}
                {tab==='Frames'&&<Previews label="Frames" active={display.frame||'None'} choose={preview} options={['None',...FRAMES].map(n=>[n,{frame:n==='None'?null:n}])}/>}
                {tab==='Collage'&&<Collage {...{s,commit,bmp,assets,sel,setSel,slide}} add={addPhotos} busy={busy.startsWith('Opening')}/>}
                {tab==='Colour'&&<Selective s={display} bmp={bmp} mask={assets.mask} detect={()=>cutOut(false)} busy={busy.startsWith('Removing')} trial={trial}/>}
                {tab === 'Text' && <><input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && add(text, false)} placeholder="Type text"/><button onClick={() => add(text, false)}>Add</button></>}
                {tab === 'Stickers' && <StickerSheet photo onPick={insertSticker} onDone={()=>setTab('')}/>}
                {t && !cropping && <><label>Size<input type="range" min={3} max={60} value={t.size} onPointerDown={() => { merging.current = 'armed'; }} onPointerUp={end} onChange={e => commit(d => { d.texts.find(i => i.id === sel).size = +e.target.value; })}/></label>
                    {!t.sticker && <input type="color" aria-label="Text colour" value={t.color} onChange={e => commit(d => { d.texts.find(i => i.id === sel).color = e.target.value; })}/>}
                    <button onClick={() => { commit(d => { d.texts = d.texts.filter(i => i.id !== sel); }); setSel(null); }}>Delete</button></>}
            </PhotoSource.Provider></div>}
            <nav aria-label="Photo tools">{TABS.map(x => { const Icon = ICONS[x]; return <button key={x} aria-pressed={tab===x} className={tab === x ? 'on' : ''} onClick={() => setTab(tab === x ? '' : x)}><Icon size={22}/><span>{x}</span></button>; })}</nav>
        </footer>
    </div>);
}
