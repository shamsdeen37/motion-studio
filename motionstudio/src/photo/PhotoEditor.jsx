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
import { BANDS, COLLAGES, CURVE_POINTS, CURVES, FRAMES } from './pro';
import { removeBg } from '../editor/bgRemoval';
import { IMAGE_ACCEPT, toUsableImage } from '../media/formats';
import Templates from './Templates';
import { EFFECTS, LIGHT } from './tone';
import { Check, Contrast, Crop, Droplets, Frame, Layers, LayoutGrid, LayoutTemplate, Paintbrush, Pipette, Scissors, SlidersHorizontal, Smile, Sparkles, Spline, Sun, Type, Wand2 } from 'lucide-react';
import './photo.css';

const TABS = ['Templates', 'Crop', 'Cut out', 'Brush', 'Layers', 'Enhance', 'Light', 'Effects', 'Looks', 'Gradients', 'Adjust', 'Curves', 'Colour mix', 'Frames', 'Collage', 'Text', 'Stickers'];
const ICONS = { Templates: LayoutTemplate, Crop, 'Cut out': Scissors, Brush: Paintbrush, Layers, Enhance: Wand2, Light: Sun, Effects: Sparkles, Looks: Contrast, Gradients: Droplets, Adjust: SlidersHorizontal, Curves: Spline, 'Colour mix': Pipette, Frames: Frame, Collage: LayoutGrid, Text: Type, Stickers: Smile };
const RATIOS = [['Full', 0], ['1:1', 1], ['4:5', 4 / 5], ['9:16', 9 / 16], ['16:9', 16 / 9]];
const STICKERS = ['❤️', '🔥', '✨', '🎉', '😂', '😍', '👑', '⭐', '🌸', '🎂', '🪔', '👍'];

export default function PhotoEditor() {
    const { pid } = useParams();
    const [data, setData] = useState(null);
    useEffect(() => {
        let on = true;
        (async () => {
            const { rec, project } = await loadSaved(pid);
            const file = rec && await loadFile(rec.files.images[0].key);
            const bmp = file && await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
            const read = async (key) => { const f = await loadFile(key); return f ? createImageBitmap(f).catch(() => null) : null; };
            const mask = rec && await read(`${rec.id}:mask`), images = {};
            for (const { key } of rec?.files.images.slice(2) ?? []) images[key] = await read(key);
            if (on) setData(bmp ? { rec, project, bmp, file, start: { mask, images } } : { missing: true });
        })();
        return () => { on = false; };
    }, [pid]);
    if (!data) return <p className="wrap">Loading photo…</p>;
    if (data.missing) return <div className="wrap"><p>This photo was not found in this browser.</p><Link to="/photo" className="btn">My photos</Link></div>;
    return <Inner key={pid} {...data}/>;
}

function Inner({ rec, project, bmp, file, start }) {
    const [assets, setAssets] = useState(start), [busy, setBusy] = useState(''), [brush, setBrush] = useState({ mode: 'heal', size: 4, color: '#ff3b6b' }), [line, setLine] = useState('');
    const extra = useRef(rec.files.images.slice(2).map(x => x.key));
    const [h, setH] = useState(() => initialState(project));
    const s = h.present, cur = useRef(h), cv = useRef(null), drag = useRef(null), merging = useRef(false);
    const [tab, setTab] = useState('Templates'), [compare, setCompare] = useState(false), [split, setSplit] = useState(50), old = useRef(null), [sel, setSel] = useState(null), [text, setText] = useState(''), [saved, setSaved] = useState('Saved on this device');
    const [style, setStyle] = useState('Natural'), copy = useRef(null);
    useBack(!!sel, () => setSel(null));
    useBack(compare, () => setCompare(false));
    const slide = (label, value, apply, min = -100, max = 100) => <label key={label}>{label}<input type="range" min={min} max={max} value={value} onPointerDown={() => { merging.current = 'armed'; }} onPointerUp={end} onChange={e => commit(d => apply(d, +e.target.value))}/></label>;
    const [band, setBand] = useState('red');
    const cropping = tab === 'Crop', t = s.texts.find(x => x.id === sel);

    const set = (n) => { cur.current = n; setH(n); };
    // everything between pointer down and up (a drag, a slider) is one undo step
    const commit = (fn) => { const d = clone(cur.current.present); fn(d); set(pushState(cur.current, d, merging.current === true)); if (drag.current || merging.current === 'armed') merging.current = true; };
    const begin = () => { merging.current = false; drag.current ??= {}; };
    const end = () => { merging.current = false; drag.current = null; };

    useEffect(() => { const el = cv.current; draw(el, bmp, s, 1200, cropping, 1, assets); el.style.setProperty('--r', el.width / el.height); }, [bmp, s, cropping, assets]); // --r lets CSS fit it to the window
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
        copy.current = setTimeout(() => { const out = document.createElement('canvas'); draw(out, bmp, s, 4096, false, s.hd ? 2 : 1, assets); out.toBlob(async b => { if (!b || !(await saveFile(key, b))) setSaved('Edited copy not saved: storage is full or blocked'); }, s.bgRemoved || s.strokes?.some(x => x.mode === 'erase') ? 'image/png' : 'image/jpeg', 0.92); }, 900);
        putProject({ ...rec, updated, edited: true, project: s, files: { ...rec.files, images: [rec.files.images[0], { key }, ...extra.current.map(k => ({ key: k }))] } }).then(() => setSaved('Saved on this device'), () => setSaved('Not saved: browser storage is full or blocked'));
    }, [s]); // eslint-disable-line react-hooks/exhaustive-deps

    const point = (e) => { const r = cv.current.getBoundingClientRect(), c = (v) => Math.min(1, Math.max(0, v)); return [c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)]; };
    function down(e) {
        begin(); e.currentTarget.setPointerCapture(e.pointerId);
        const [x, y] = point(e);
        if (cropping) { drag.current = { x, y }; return; }
        if (tab === 'Brush') { drag.current = { pts: [[x, y]] }; setLine(`${x * 100},${y * 100}`); return; }
        const layer = [...(s.layers ?? [])].reverse().find(i => Math.hypot(i.x - x, i.y - y) < i.size / 200);
        const hit = [...s.texts].reverse().find(i => Math.abs(i.x - x) < 0.2 && Math.abs(i.y - y) < 0.08);
        const found = hit ?? layer; setSel(found?.id ?? null); drag.current = { id: found?.id };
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
        } else if (g.id) commit(d => { Object.assign([...d.texts, ...(d.layers ?? [])].find(i => i.id === g.id), { x, y }); });
    }
    function up() {
        const pts = drag.current?.pts; end(); setLine('');
        if (pts) commit(d => { (d.strokes ??= []).push({ ...brush, pts: pts.map(([x, y]) => toSource(x, y, bmp, d)) }); });
    }
    async function cutOut() {
        try {
            if (!assets.mask) {
                setBusy('Removing background…');
                const png = await removeBg(file, p => setBusy(`Removing background ${p.pct}%`));
                await saveFile(`${rec.id}:mask`, png);
                extra.current.push(`${rec.id}:mask`);
                const mask = await createImageBitmap(png);
                setAssets(a => ({ ...a, mask }));
            }
            commit(d => { d.bgRemoved = true; }); setBusy('');
        } catch { setBusy('Background removal failed. Try again.'); }
    }
    async function addLayer(picked) {
        if (!picked) return;
        try {
            const img = await toUsableImage(picked), bitmap = await createImageBitmap(img), id = Date.now().toString(36), key = `${rec.id}:layer:${id}`;
            if (!(await saveFile(key, img))) return setBusy('Could not save the layer: storage is full or blocked.');
            extra.current.push(key);
            setAssets(a => ({ ...a, images: { ...a.images, [key]: bitmap } }));
            commit(d => { (d.layers ??= []).push({ id, key, x: 0.5, y: 0.5, size: 50, angle: 0, opacity: 100, blend: 'source-over' }); }); setSel(id);
        } catch { setBusy('This picture cannot be opened.'); }
    }
    const layer = s.layers?.find(x => x.id === sel), inLayer = (d) => d.layers.find(i => i.id === sel);
    function ratio(r) { // the largest centred area with this shape
        const [W, H] = turned(bmp, s), w = !r ? 1 : Math.min(1, (H * r) / W), hh = !r ? 1 : Math.min(1, W / r / H);
        commit(d => { d.crop = { x: (1 - w) / 2, y: (1 - hh) / 2, w, h: hh }; });
    }
    const add = (value, sticker) => { if (!value.trim()) return; const id = Date.now().toString(36); commit(d => { d.texts.push({ id, text: value.trim(), sticker, x: 0.5, y: 0.5, size: sticker ? 20 : 10, color: '#ffffff' }); }); setSel(id); setText(''); };
    const turn = (fn) => commit(d => { fn(d); d.crop = FRESH.crop; });
    function save(type) {
        const out = document.createElement('canvas');
        draw(out, bmp, s, 4096, false, s.hd ? 2 : 1, assets);
        if (type === 'jpeg') { const c = out.getContext('2d'); c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#fff'; c.fillRect(0, 0, out.width, out.height); }
        out.toBlob(b => b && downloadBlob(b, `${rec.name}.${type === 'jpeg' ? 'jpg' : 'png'}`), `image/${type}`, 0.92);
    }
    const c = s.crop;

    return (<div className="pe">
        <header>
            <Link to="/photo" className="btn ghost sm">Back</Link><small>{saved}</small>
            <button className="btn ghost sm" disabled={!h.past.length} onClick={() => set(undoState(cur.current))}>Undo</button>
            <button className="btn ghost sm" disabled={!h.future.length} onClick={() => set(redoState(cur.current))}>Redo</button>
            <button className="btn ghost sm" onClick={() => setCompare(x => !x)} aria-pressed={compare}>Compare</button>
            <button className="btn ghost sm" onClick={saveBoth}>Before + after</button>
            <button className="btn sm" onClick={() => save('jpeg')}>Save</button>
            <button className="btn sm" onClick={() => save('png')}>PNG</button>
        </header>
        <main><div className="pe-pic" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <canvas ref={cv}/>
            {compare && !cropping && <><canvas ref={old} className="pe-before" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}/><svg viewBox="0 0 100 100" preserveAspectRatio="none"><line x1={split} x2={split} y1="0" y2="100" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke"/></svg></>}
            {line && <svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points={line}/></svg>}
            {cropping && <i style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` }}/>}
        </div></main>
        <footer>
            {compare && !cropping && <div className="pe-split">Before<input type="range" aria-label="Before and after divider" min={0} max={100} value={split} onChange={e => setSplit(+e.target.value)}/>After</div>}
            {tab && <div className="pe-head"><b>{tab}</b><button aria-label="Done" onClick={() => setTab('')}><Check size={20}/></button></div>}
            {(tab || t || busy) && <div className="pe-tools">
                {tab === 'Templates' && <><Templates bmp={bmp} s={s} commit={commit}/>{s.grade && slide('strength', s.grade.strength, (d, v) => { d.grade.strength = v; }, 0)}</>}
                {(tab === 'Light' || tab === 'Effects') && (tab === 'Light' ? LIGHT : EFFECTS).map(([k, min]) => slide(k, s.tone?.[k] ?? 0, (d, v) => { d.tone = { ...d.tone, [k]: v }; }, min))}
                {cropping && <>{RATIOS.map(([l, r]) => <button key={l} onClick={() => ratio(r)}>{l}</button>)}
                    <button onClick={() => turn(d => { d.rot = (d.rot + (d.flip ? 3 : 1)) % 4; })}>Rotate</button>
                    <button onClick={() => turn(d => { d.flip = !d.flip; })}>Flip</button></>}
                {tab === 'Enhance' && <><button onClick={() => commit(d => { d.enhance = true; d.hd = true; d.sharpen = 35; })}>Upgrade quality</button><button className={s.enhance ? 'on' : ''} onClick={() => commit(d => { d.enhance = !d.enhance; })}>Auto enhance</button>
                    <button className={s.hd ? 'on' : ''} onClick={() => commit(d => { d.hd = !d.hd; })}>2× size on save</button>
                    {slide('sharpen', s.sharpen ?? 0, (d, v) => { d.sharpen = v; }, 0)}
                    <button onClick={() => commit(d => { const { crop, rot, flip, texts, strokes, layers, bgRemoved, bgColor, hd, frame, collage } = d; Object.assign(d, clone(FRESH), { crop, rot, flip, texts, strokes, layers, bgRemoved, bgColor, hd, frame, collage }); })}>Reset colours</button></>}
                {tab === 'Looks' && <><select aria-label="Style" value={style} onChange={e => setStyle(e.target.value)}>{LOOK_STYLES.map(x => <option key={x}>{x}</option>)}</select>
                    <button onClick={() => commit(d => { d.look = null; d.filter = 'none'; })}>None</button>
                    {LOOK_VARIANTS.map(v => <button key={v} className={s.look === `${style}/${v}` ? 'on' : ''} onClick={() => commit(d => { d.look = `${style}/${v}`; d.filter = 'none'; })}>{style} {v}</button>)}
                    {s.look && slide('strength', s.lookAmount ?? 100, (d, v) => { d.lookAmount = v; }, 0)}</>}
                {tab === 'Gradients' && <><button onClick={() => commit(d => { d.grad = null; })}>None</button>
                    {s.grad && <><select aria-label="Blend" value={s.grad.blend} onChange={e => commit(d => { d.grad.blend = e.target.value; })}>{BLENDS.map(x => <option key={x}>{x}</option>)}</select>
                        {slide('strength', s.grad.strength, (d, v) => { d.grad.strength = v; }, 0)}{slide('angle', s.grad.angle, (d, v) => { d.grad.angle = v; }, 0, 360)}</>}
                    {GRADIENTS.map(([n, from, to]) => <button key={n} aria-label={n} title={n} className={`pe-swatch${s.grad?.name === n ? ' on' : ''}`} style={{ background: `linear-gradient(45deg, ${from}, ${to})` }} onClick={() => commit(d => { d.grad = { blend: 'soft-light', strength: 70, angle: 45, ...d.grad, name: n }; })}/>)}</>}
                {tab === 'Adjust' && ['brightness', 'contrast', 'saturation', 'warmth', 'tint', 'fade', 'vignette', 'grain'].map((k, i) => slide(k, s[k] ?? 0, (d, v) => { d[k] = v; }, i < 5 ? -100 : 0))}
                {tab === 'Cut out' && <><button disabled={busy.startsWith('Removing')} onClick={cutOut}>Remove background</button>
                    <button onClick={() => commit(d => { d.bgRemoved = false; d.bgColor = null; })}>Restore</button>
                    <label>new background<input type="color" value={s.bgColor ?? '#ffffff'} onChange={e => commit(d => { d.bgColor = e.target.value; })}/></label></>}
                {tab === 'Brush' && <>{[['heal', 'Spot heal'], ['erase', 'Eraser'], ['paint', 'Paint']].map(([m, l]) => <button key={m} className={brush.mode === m ? 'on' : ''} onClick={() => setBrush({ ...brush, mode: m })}>{l}</button>)}
                    <label>size<input type="range" min={1} max={20} value={brush.size} onChange={e => setBrush({ ...brush, size: +e.target.value })}/></label>
                    {brush.mode === 'paint' && <input type="color" aria-label="Brush colour" value={brush.color} onChange={e => setBrush({ ...brush, color: e.target.value })}/>}</>}
                {tab === 'Layers' && <><label className="pe-add">Add photo<input type="file" hidden accept={IMAGE_ACCEPT} onChange={e => { addLayer(e.target.files[0]); e.target.value = ''; }}/></label>
                    {layer && <>{slide('size', layer.size, (d, v) => { inLayer(d).size = v; }, 5, 200)}{slide('opacity', layer.opacity, (d, v) => { inLayer(d).opacity = v; }, 0)}{slide('angle', layer.angle, (d, v) => { inLayer(d).angle = v; }, -180, 180)}
                        <select aria-label="Blend mode" value={layer.blend} onChange={e => commit(d => { inLayer(d).blend = e.target.value; })}>{['source-over', 'multiply', 'screen', 'overlay', 'soft-light', 'darken', 'lighten', 'difference'].map(x => <option key={x} value={x}>{x === 'source-over' ? 'normal' : x}</option>)}</select>
                        <button onClick={() => { commit(d => { d.layers = d.layers.filter(i => i.id !== sel); }); setSel(null); }}>Delete layer</button></>}</>}
                {busy && <small role="status">{busy}</small>}
                {tab === 'Enhance' && slide('smooth skin', s.smooth ?? 0, (d, v) => { d.smooth = v; }, 0)}
                {tab === 'Curves' && <>{Object.entries(CURVES).map(([n, v]) => <button key={n} onClick={() => commit(d => { d.curve = [...v]; })}>{n}</button>)}
                    {CURVE_POINTS.map((n, i) => slide(n, s.curve?.[i] ?? 0, (d, v) => { d.curve ??= [0, 0, 0, 0, 0]; d.curve[i] = v; }, -50, 50))}</>}
                {tab === 'Colour mix' && <><select aria-label="Colour" value={band} onChange={e => setBand(e.target.value)}>{BANDS.map(([n]) => <option key={n}>{n}</option>)}</select>
                    {['hue', 'saturation', 'lightness'].map((n, i) => slide(`${band} ${n}`, s.hsl?.[band]?.[i] ?? 0, (d, v) => { d.hsl ??= {}; d.hsl[band] ??= [0, 0, 0]; d.hsl[band][i] = v; }))}</>}
                {tab === 'Frames' && ['None', ...FRAMES].map(n => <button key={n} className={(s.frame ?? 'None') === n ? 'on' : ''} onClick={() => commit(d => { d.frame = n === 'None' ? null : n; })}>{n}</button>)}
                {tab === 'Collage' && <>{['None', ...Object.keys(COLLAGES)].map(n => <button key={n} className={(s.collage ?? 'None') === n ? 'on' : ''} onClick={() => commit(d => { d.collage = n === 'None' ? null : n; })}>{n}</button>)}
                    <label className="pe-add">Add photo<input type="file" hidden accept={IMAGE_ACCEPT} onChange={e => { addLayer(e.target.files[0]); e.target.value = ''; }}/></label></>}
                {tab === 'Text' && <><input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && add(text, false)} placeholder="Type text"/><button onClick={() => add(text, false)}>Add</button></>}
                {tab === 'Stickers' && STICKERS.map(x => <button key={x} onClick={() => add(x, true)}>{x}</button>)}
                {t && !cropping && <><label>Size<input type="range" min={3} max={60} value={t.size} onPointerDown={() => { merging.current = 'armed'; }} onPointerUp={end} onChange={e => commit(d => { d.texts.find(i => i.id === sel).size = +e.target.value; })}/></label>
                    {!t.sticker && <input type="color" aria-label="Text colour" value={t.color} onChange={e => commit(d => { d.texts.find(i => i.id === sel).color = e.target.value; })}/>}
                    <button onClick={() => { commit(d => { d.texts = d.texts.filter(i => i.id !== sel); }); setSel(null); }}>Delete</button></>}
            </div>}
            <nav>{TABS.map(x => { const Icon = ICONS[x]; return <button key={x} className={tab === x ? 'on' : ''} onClick={() => setTab(tab === x ? '' : x)}><Icon size={22}/><span>{x}</span></button>; })}</nav>
        </footer>
    </div>);
}
