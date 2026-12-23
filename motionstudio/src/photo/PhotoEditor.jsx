import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { loadAudio as loadFile } from '../audio/store';
import { journalKey, loadSaved, putProject } from '../editor/projects';
import { clone, initialState, pushState, redoState, undoState } from '../editor/history';
import { downloadBlob } from '../audio/extract';
import { draw, FILTERS, FRESH, turned } from './render';
import './photo.css';

const TABS = ['Crop', 'Filters', 'Adjust', 'Text', 'Stickers'];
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
            if (on) setData(bmp ? { rec, project, bmp } : { missing: true });
        })();
        return () => { on = false; };
    }, [pid]);
    if (!data) return <p className="wrap">Loading photo…</p>;
    if (data.missing) return <div className="wrap"><p>This photo was not found in this browser.</p><Link to="/photo" className="btn">My photos</Link></div>;
    return <Inner key={pid} {...data}/>;
}

function Inner({ rec, project, bmp }) {
    const [h, setH] = useState(() => initialState(project));
    const s = h.present, cur = useRef(h), cv = useRef(null), drag = useRef(null), merging = useRef(false);
    const [tab, setTab] = useState('Filters'), [sel, setSel] = useState(null), [text, setText] = useState(''), [saved, setSaved] = useState('Saved on this device');
    const cropping = tab === 'Crop', t = s.texts.find(x => x.id === sel);

    const set = (n) => { cur.current = n; setH(n); };
    // everything between pointer down and up (a drag, a slider) is one undo step
    const commit = (fn) => { const d = clone(cur.current.present); fn(d); set(pushState(cur.current, d, merging.current === true)); if (drag.current || merging.current === 'armed') merging.current = true; };
    const begin = () => { merging.current = false; drag.current ??= {}; };
    const end = () => { merging.current = false; drag.current = null; };

    useEffect(() => { const el = cv.current; draw(el, bmp, s, 1200, cropping); el.style.setProperty('--r', el.width / el.height); }, [bmp, s, cropping]); // --r lets CSS fit it to the window
    const first = useRef(true);
    useEffect(() => { // save on every change
        if (first.current && s === project) return;
        first.current = false;
        const updated = Date.now();
        try { localStorage.setItem(journalKey(rec.id), JSON.stringify({ updated, project: s })); } catch { /* IndexedDB still saves */ }
        putProject({ ...rec, updated, project: s }).then(() => setSaved('Saved on this device'), () => setSaved('Not saved: browser storage is full or blocked'));
    }, [s]); // eslint-disable-line react-hooks/exhaustive-deps

    const point = (e) => { const r = cv.current.getBoundingClientRect(), c = (v) => Math.min(1, Math.max(0, v)); return [c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)]; };
    function down(e) {
        begin(); e.currentTarget.setPointerCapture(e.pointerId);
        const [x, y] = point(e);
        if (cropping) { drag.current = { x, y }; return; }
        const hit = [...s.texts].reverse().find(i => Math.abs(i.x - x) < 0.2 && Math.abs(i.y - y) < 0.08);
        setSel(hit?.id ?? null); drag.current = { id: hit?.id };
    }
    function move(e) {
        const g = drag.current; if (!g || !e.buttons) return;
        const [x, y] = point(e);
        if (cropping) {
            const w = Math.abs(x - g.x), hh = Math.abs(y - g.y);
            if (w > 0.03 && hh > 0.03) commit(d => { d.crop = { x: Math.min(x, g.x), y: Math.min(y, g.y), w, h: hh }; });
        } else if (g.id) commit(d => { Object.assign(d.texts.find(i => i.id === g.id), { x, y }); });
    }
    function ratio(r) { // the largest centred area with this shape
        const [W, H] = turned(bmp, s), w = !r ? 1 : Math.min(1, (H * r) / W), hh = !r ? 1 : Math.min(1, W / r / H);
        commit(d => { d.crop = { x: (1 - w) / 2, y: (1 - hh) / 2, w, h: hh }; });
    }
    const add = (value, sticker) => { if (!value.trim()) return; const id = Date.now().toString(36); commit(d => { d.texts.push({ id, text: value.trim(), sticker, x: 0.5, y: 0.5, size: sticker ? 20 : 10, color: '#ffffff' }); }); setSel(id); setText(''); };
    const turn = (fn) => commit(d => { fn(d); d.crop = FRESH.crop; });
    function save(type) {
        const out = document.createElement('canvas');
        draw(out, bmp, s, 4096);
        if (type === 'jpeg') { const c = out.getContext('2d'); c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#fff'; c.fillRect(0, 0, out.width, out.height); }
        out.toBlob(b => b && downloadBlob(b, `${rec.name}.${type === 'jpeg' ? 'jpg' : 'png'}`), `image/${type}`, 0.92);
    }
    const c = s.crop;

    return (<div className="pe">
        <header>
            <Link to="/photo" className="btn ghost sm">Back</Link><small>{saved}</small>
            <button className="btn ghost sm" disabled={!h.past.length} onClick={() => set(undoState(cur.current))}>Undo</button>
            <button className="btn ghost sm" disabled={!h.future.length} onClick={() => set(redoState(cur.current))}>Redo</button>
            <button className="btn sm" onClick={() => save('jpeg')}>JPG</button>
            <button className="btn sm" onClick={() => save('png')}>PNG</button>
        </header>
        <main><div className="pe-pic" onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
            <canvas ref={cv}/>
            {cropping && <i style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%`, width: `${c.w * 100}%`, height: `${c.h * 100}%` }}/>}
        </div></main>
        <footer>
            <div className="pe-tools">
                {cropping && <>{RATIOS.map(([l, r]) => <button key={l} onClick={() => ratio(r)}>{l}</button>)}
                    <button onClick={() => turn(d => { d.rot = (d.rot + (d.flip ? 3 : 1)) % 4; })}>Rotate</button>
                    <button onClick={() => turn(d => { d.flip = !d.flip; })}>Flip</button></>}
                {tab === 'Filters' && Object.keys(FILTERS).map(f => <button key={f} className={s.filter === f ? 'on' : ''} onClick={() => commit(d => { d.filter = f; })}>{f}</button>)}
                {tab === 'Adjust' && ['brightness', 'contrast', 'saturation'].map(k => <label key={k}>{k}
                    <input type="range" min={-100} max={100} value={s[k]} onPointerDown={() => { merging.current = 'armed'; }} onPointerUp={end} onChange={e => commit(d => { d[k] = +e.target.value; })}/></label>)}
                {tab === 'Text' && <><input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && add(text, false)} placeholder="Type text"/><button onClick={() => add(text, false)}>Add</button></>}
                {tab === 'Stickers' && STICKERS.map(x => <button key={x} onClick={() => add(x, true)}>{x}</button>)}
                {t && !cropping && <><label>Size<input type="range" min={3} max={60} value={t.size} onPointerDown={() => { merging.current = 'armed'; }} onPointerUp={end} onChange={e => commit(d => { d.texts.find(i => i.id === sel).size = +e.target.value; })}/></label>
                    {!t.sticker && <input type="color" aria-label="Text colour" value={t.color} onChange={e => commit(d => { d.texts.find(i => i.id === sel).color = e.target.value; })}/>}
                    <button onClick={() => { commit(d => { d.texts = d.texts.filter(i => i.id !== sel); }); setSel(null); }}>Delete</button></>}
            </div>
            <nav>{TABS.map(x => <button key={x} className={tab === x ? 'on' : ''} onClick={() => setTab(x)}>{x}</button>)}</nav>
        </footer>
    </div>);
}
