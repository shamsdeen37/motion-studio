import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Image as ImageIcon, Minus, Shapes, Sparkles, Sticker, Type, Video, ChevronLeft, ChevronRight, Copy, Diamond, Eye, EyeOff, Magnet, Maximize2, MousePointerClick, Redo2, Scissors, Trash2, Undo2, ZoomIn, ZoomOut, PictureInPicture2, CopyPlus, ClipboardPaste } from 'lucide-react';
import { KINDS, SCENE_TRACKS } from './schema';
import { buildLanes, getLayer } from './ops';
import { patchKey } from './tracks';
import { ALIGN, has, toggle } from './multi';
import { cutsOf } from './cuts';
import { FX_MIME } from './FxPanel';
import SoundRows from './SoundRows';
import { groupDelta, moveGroup } from './groupDrag';
import AudioRows from './AudioRow';

const ICONS = { image: ImageIcon, text: Type, sticker: Sticker, shape: Shapes, line: Minus, effect: Sparkles, scene: Video };
const ROW = 42, MIN_PPS = 2, MAX_PPS = 400, MIN_CLIP = 0.05;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const colorOf = (kind) => (kind === 'scene' ? '#64748b' : KINDS[kind].color);
const near = (v, pts, th) => pts.reduce((b, p) => (Math.abs(p - v) < th && (b == null || Math.abs(p - v) < Math.abs(b - v)) ? p : b), null);
export const fmtTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const tickLabel = (t) => (t >= 60 ? `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}` : Number.isInteger(+t.toFixed(3)) ? `${Math.round(t)}s` : `${+t.toFixed(2)}s`);

function Tool({ icon: Icon, label, title, onClick, disabled, on }) {
    return <button className={'ed-tb' + (on ? ' on' : '')} title={title} disabled={disabled} onClick={onClick}><Icon size={15} /><span>{label}</span></button>;
}

/**
 * CapCut-style timeline.
 *  - clips that do not overlap share a track; drag a clip to move it, drag its ends to trim
 *  - clips snap to the playhead, to each other and to the ends of the video (hold Alt for free movement)
 *  - click/drag the ruler or any empty space to move the playhead; Ctrl+wheel (or the slider) zooms
 *  - one drag = one undo step
 */
export default function Timeline({ onAddMusic, onAddText, project, time, setTime, sel, setSel, trackKey, setTrackKey, selKey, setSelKey, commit, begin, end, pps, setPps, thumbs = [], tools, audioBuffer, peaks, picked = [], selectItems, onAlign, onRipple, activeCut, onCut, onDropFx, magnetOn, onMagnet, buffers = {}, onDropFiles, onHeight, onAddKind, showBar }) {
    const scroller = useRef(null), ruler = useRef(null), frozen = useRef(null), pending = useRef(null), ppsRef = useRef(pps), timeRef = useRef(time), hands = useRef(0), auto = useRef(false);
    const [snapAt, setSnapAt] = useState(null), [, force] = useState(0);
    const content = useRef(null), [box, setBox] = useState(null), [multiMode, setMultiMode] = useState(false); // multiMode = touch screens have no Ctrl key
    ppsRef.current = pps; timeRef.current = time;
    const [mini] = useState(() => !!window.matchMedia?.('(max-width:900px),(max-height:500px) and (pointer:coarse)').matches);
    const LABEL = mini ? 40 : 56;
    const [open, setOpen] = useState({}); // which kinds show all their rows
    const [recent, setRecent] = useState(['image:0']); // phone: the last two rows touched are tall
    const touch = (key) => setRecent(a => (a[0] === key ? a : [key, ...a.filter(k => k !== key)].slice(0, 2)));
    const selKind = sel?.kind, selI = sel?.i;
    // phone: drag the grip to make the timeline taller or shorter
    const grip = (e) => {
        e.preventDefault();
        const y0 = e.clientY, h0 = e.currentTarget.parentElement.offsetHeight;
        const move = (ev) => onHeight(Math.round(clamp(h0 + y0 - ev.clientY, 120, window.innerHeight * 0.6)));
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    };
    const dur = project.duration, fps = project.fps, width = dur * pps;
    const rows = buildLanes(project, frozen.current);
    const cuts = cutsOf(project), [drop, setDrop] = useState(null);
    // track header switch: hide (or mute) everything on one track
    const rowHidden = (r) => r.clips.every(c => getLayer(project, c)?.hidden);
    const toggleRow = (r) => { const hide = !rowHidden(r); commit(d => { for (const c of r.clips) { const l = getLayer(d, c); if (l) l.hidden = hide; } }); };
    const q = (v) => +(Math.round(v * fps) / fps).toFixed(3);
    const lastT = dur - 1 / fps;

    // ---- zoom with Ctrl/Cmd + wheel, keeping the time under the cursor fixed
    useEffect(() => {
        const el = scroller.current;
        const onWheel = (e) => {
            if (!(e.ctrlKey || e.metaKey)) return;
            e.preventDefault();
            const cx = e.clientX - el.getBoundingClientRect().left, p = ppsRef.current, np = clamp(p * Math.exp(-e.deltaY * 0.0015), MIN_PPS, MAX_PPS);
            pending.current = ((el.scrollLeft + cx - LABEL) / p) * np + LABEL - cx;
            setPps(np);
        };
        // two-finger pinch on a phone zooms the same way, keeping the time between the fingers fixed
        let d0 = 0, p0 = 0;
        const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
        const onTs = (e) => { if (e.touches.length === 2) { d0 = dist(e.touches); p0 = ppsRef.current; } else d0 = 0; };
        const onTm = (e) => {
            if (e.touches.length !== 2 || !d0) return;
            e.preventDefault();
            const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - el.getBoundingClientRect().left, p = ppsRef.current, np = clamp((p0 * dist(e.touches)) / d0, MIN_PPS, MAX_PPS);
            pending.current = ((el.scrollLeft + mx - LABEL) / p) * np + LABEL - mx;
            setPps(np);
        };
        const onTe = () => { d0 = 0; };
        el.addEventListener('wheel', onWheel, { passive: false });
        el.addEventListener('touchstart', onTs, { passive: true }); el.addEventListener('touchmove', onTm, { passive: false }); el.addEventListener('touchend', onTe);
        return () => { el.removeEventListener('wheel', onWheel); el.removeEventListener('touchstart', onTs); el.removeEventListener('touchmove', onTm); el.removeEventListener('touchend', onTe); };
    }, [setPps]);
    useLayoutEffect(() => { if (pending.current != null) { scroller.current.scrollLeft = Math.max(0, pending.current); pending.current = null; } }, [pps]);
    // keep the playhead on screen while playing / scrubbing
    useEffect(() => {
        const el = scroller.current, x = LABEL + time * ppsRef.current;
        if (Date.now() - hands.current < 2500) return;
        if (x > el.scrollLeft + el.clientWidth - 24 || x < el.scrollLeft + LABEL) { auto.current = true; el.scrollLeft = Math.max(0, x - LABEL - 48); }
    }, [time]);
    const fit = () => { const el = scroller.current; setPps(clamp((el.clientWidth - LABEL - 28) / dur, MIN_PPS, MAX_PPS)); el.scrollLeft = 0; };
    // phone: show the whole video on open and whenever new media changes its length
    const media = new Set(project.imageLayers.map(l => l.vid ?? l.slot)).size;
    useEffect(() => { if (!mini) return; const id = requestAnimationFrame(fit); return () => cancelAnimationFrame(id); }, [mini, dur, media]); // eslint-disable-line react-hooks/exhaustive-deps

    // ---- dragging a transition / effect / filter from the panel
    function target(e) {
        const time = clamp((e.clientX - ruler.current.getBoundingClientRect().left) / ppsRef.current, 0, lastT);
        const clip = e.target.closest?.('[data-item^="image:"]');
        const cut = cuts.reduce((b, c) => (Math.abs(c.t - time) * ppsRef.current < 60 && (!b || Math.abs(c.t - time) < Math.abs(b.t - time)) ? c : b), null);
        return { time, cut, clip: clip ? +clip.dataset.item.split(':')[1] : null };
    }
    const dragOver = (e) => { if (![FX_MIME, 'Files'].some(x => e.dataTransfer.types.includes(x))) return; e.preventDefault(); setDrop(target(e)); };
    function dropFx(e) {
        const raw = e.dataTransfer.getData(FX_MIME);
        setDrop(null);
        const files = [...(e.dataTransfer.files ?? [])].filter(f => /^(audio|video)\//.test(f.type));
        if (files.length) { e.preventDefault(); onDropFiles(files, target(e).time); return; }
        if (!raw) return;
        e.preventDefault(); onDropFx(JSON.parse(raw), target(e));
    }

    // ---- playhead
    function seek(e) {
        if (e.button !== 0) return;
        e.preventDefault();
        hands.current = 0;
        const left = ruler.current.getBoundingClientRect().left;
        const at = (ev) => setTime(clamp((ev.clientX - left) / ppsRef.current, 0, lastT));
        at(e);
        const up = () => { window.removeEventListener('pointermove', at); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
        window.addEventListener('pointermove', at); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    }

    // ---- clips
    function snapPoints(skip = []) {
        const p = [0, dur, timeRef.current, ...(project.beats ?? [])], a = project.audio;
        if (a && !has(skip, { kind: 'audio' })) p.push(a.start, a.start + (a.trimEnd ?? a.fileDuration) - (a.trimStart ?? 0));
        for (const r of rows) for (const c of r.clips) if (!has(skip, c) && c.kind !== 'scene' && !c.beat) p.push(c.start, c.end);
        (project.audioClips ?? []).forEach((c, i) => { if (!has(skip, { kind: 'sound', i })) p.push(c.start, c.end); });
        return p;
    }
    const freeze = () => { frozen.current = new Map(rows.flatMap(r => r.clips.map(c => [`${c.kind}:${c.i}`, +r.key.split(':')[1]]))); };
    const listen = (move, up) => {
        const done = (ev) => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', done); window.removeEventListener('pointercancel', done); up(ev); };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', done); window.addEventListener('pointercancel', done);
    };

    // press on a clip (or the music): select it, or add to / remove from the selection, then drag everything selected
    function pressClip(e, item) {
        if (e.button !== 0) return;
        const additive = multiMode || e.ctrlKey || e.metaKey || e.shiftKey, already = has(picked, item);
        if (e.pointerType === 'touch' && !already) { // first tap selects; dragging works once selected
            e.stopPropagation();
            const x = e.clientX, y = e.clientY;
            listen(() => { }, (ev) => { if (ev.type === 'pointerup' && Math.hypot(ev.clientX - x, ev.clientY - y) < 8) { if (additive) selectItems([...picked, item]); else setSel(item); } });
            return;
        }
        e.stopPropagation(); e.preventDefault();
        if (additive && !already) { selectItems([...picked, item]); return; }
        const group = already ? picked : [item];
        if (!already) setSel(item);
        const x0 = e.clientX, y0 = e.clientY, origin = project, pts = snapPoints(group);
        let moved = false;
        const move = (ev) => {
            if (!moved) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 6) return; moved = true; freeze(); begin(); }
            const r = groupDelta(origin, group, (ev.clientX - x0) / ppsRef.current, { points: ev.altKey ? [] : pts, threshold: 8 / ppsRef.current, fps });
            setSnapAt(r.snapAt);
            commit(d => moveGroup(origin, d, group, r.dt));
        };
        listen(move, (ev) => {
            if (moved) { end(); frozen.current = null; setSnapAt(null); force(n => n + 1); }
            else if (additive) selectItems(toggle(picked, item));
            else if (group.length > 1) setSel(item); // a plain click on one of many keeps only that one
        });
    }

    // drag across empty timeline space = box select; a plain click moves the playhead
    function pressEmpty(e) {
        if (e.button !== 0) return;
        if (e.pointerType === 'touch') { // a tap outside a clip also drops the selection; a swipe only scrolls
            const x = e.clientX, y = e.clientY, left = ruler.current.getBoundingClientRect().left;
            listen(() => { }, (ev) => { if (ev.type === 'pointerup' && Math.hypot(ev.clientX - x, ev.clientY - y) < 8) { setTime(clamp((x - left) / ppsRef.current, 0, lastT)); setSel(null); } });
            return;
        }
        e.preventDefault();
        const host = content.current, x0 = e.clientX, y0 = e.clientY, additive = multiMode || e.ctrlKey || e.metaKey || e.shiftKey;
        const base = additive ? picked : [], at = (x0 - ruler.current.getBoundingClientRect().left) / ppsRef.current;
        const o = host.getBoundingClientRect(), ax = x0 - o.left, ay = y0 - o.top;
        let moved = false;
        const move = (ev) => {
            if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
            moved = true;
            const now = host.getBoundingClientRect(), bx = ev.clientX - now.left, by = ev.clientY - now.top;
            const rect = { left: Math.min(ax, bx), top: Math.min(ay, by), width: Math.abs(bx - ax), height: Math.abs(by - ay) };
            setBox(rect);
            const hits = [...host.querySelectorAll('[data-item]')].filter(el => {
                const r = el.getBoundingClientRect(), l = r.left - now.left, t = r.top - now.top;
                return l < rect.left + rect.width && l + r.width > rect.left && t < rect.top + rect.height && t + r.height > rect.top;
            }).map(el => { const [kind, i] = el.dataset.item.split(':'); return kind === 'audio' ? { kind } : { kind, i: +i }; });
            selectItems([...base, ...hits.filter(h => !has(base, h))]);
        };
        listen(move, () => { setBox(null); if (!moved) { setTime(clamp(at, 0, lastT)); if (!additive) setSel(null); } });
    }
    function dragClip(e, clip, mode) {
        if (e.button !== 0) return;
        const item = { kind: clip.kind, i: clip.i };
        if (clip.kind === 'scene' || clip.beat) { e.stopPropagation(); e.preventDefault(); setSel(item); return; }
        if (mode === 'move') { pressClip(e, item); return; }
        e.stopPropagation(); e.preventDefault();
        if (!has(picked, item)) setSel(item);
        const L = getLayer(project, clip), isFx = clip.kind === 'effect';
        const s0 = isFx ? (L.start ?? 0) : L.start, e0 = isFx ? s0 + L.duration : L.end, x0 = e.clientX, pts = snapPoints([item]);
        freeze();
        begin();
        const move = (ev) => {
            const dt = (ev.clientX - x0) / ppsRef.current, th = 8 / ppsRef.current, free = ev.altKey;
            let ns = s0, ne = e0, sn = null;
            if (mode === 'l') {
                ns = s0 + dt; const a = free ? null : near(ns, pts, th); if (a != null) { ns = a; sn = a; }
                ns = clamp(ns, L.vid ? Math.max(0, s0 - (L.offset ?? 0) / (L.speed ?? 1)) : 0, e0 - MIN_CLIP);
            } else {
                ne = e0 + dt; const b = free ? null : near(ne, pts, th); if (b != null) { ne = b; sn = b; }
                ne = Math.max(s0 + MIN_CLIP, ne);
                if (L.vid) ne = Math.min(ne, s0 + (L.vidDur - (L.offset ?? 0)) / (L.speed ?? 1));
            }
            ns = q(ns); ne = q(ne);
            setSnapAt(sn);
            commit(d => {
                const l = d[KINDS[clip.kind].list][clip.i];
                if (isFx) { l.start = ns; l.duration = +(ne - ns).toFixed(3); } else { if (l.vid && mode === 'l') l.offset = +((L.offset ?? 0) + (ns - s0) * (L.speed ?? 1)).toFixed(3); l.start = ns; l.end = ne; }
            });
        };
        const up = () => {
            window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
            end(); frozen.current = null; setSnapAt(null); force(n => n + 1); // re-pack tracks now that the drag is over
        };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    }
    // ---- keyframes: click = select (+ jump there), drag = retime (snaps to the playhead), Delete / right-click = remove
    function pickKey(clip, track, idx) { setTrackKey(track); setSelKey({ kind: clip.kind, i: clip.i, track, idx }); }
    function dragKey(e, clip, idx, off) {
        if (e.button !== 0) return;
        e.stopPropagation(); e.preventDefault();
        pickKey(clip, trackKey, idx);
        const x0 = e.clientX, src = clip.kind === 'scene' ? project.scene : getLayer(project, clip), tr = src?.[trackKey] ?? [], t0 = tr[idx].t;
        let moved = false;
        begin();
        const move = (ev) => {
            if (Math.abs(ev.clientX - x0) > 3) moved = true;
            if (!moved) return;
            const lo = idx > 0 ? tr[idx - 1].t + 0.02 : 0, hi = idx < tr.length - 1 ? tr[idx + 1].t - 0.02 : 1e9;
            let nt = q(t0 + (ev.clientX - x0) / ppsRef.current);
            const ph = near(nt, [timeRef.current - off], 8 / ppsRef.current);
            if (ph != null && !ev.altKey) nt = ph;
            nt = clamp(nt, lo, hi);
            commit(d => { const tgt = clip.kind === 'scene' ? d.scene : d[KINDS[clip.kind].list][clip.i]; tgt[trackKey] = patchKey(tgt[trackKey], idx, { t: +nt.toFixed(3) }); });
        };
        const up = () => {
            window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
            end(); if (!moved) setTime(clamp(off + t0, 0, lastT));
        };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    }

    useEffect(() => { const r = rows.find(x => x.clips.some(c => c.kind === selKind && c.i === selI)); if (r) touch(r.key); }, [selKind, selI]); // eslint-disable-line react-hooks/exhaustive-deps

    // ---- ruler ticks
    const majors = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120], major = majors.find(m => m * pps >= 70) ?? 120, minor = major / (major <= 0.5 ? 5 : major === 1 || major === 2 ? 4 : 5);
    const ticks = []; for (let t = 0, n = 0; t <= dur + 1e-6; n++, t = +(n * minor).toFixed(4)) ticks.push({ t, big: Math.abs(t / major - Math.round(t / major)) < 1e-6 });

    return (<div className={'ed-tl' + (mini ? ' mini' : '')}>
        {mini && <div className="ed-grip" role="separator" aria-label="Drag to resize the timeline" onPointerDown={grip} />}
        {(!mini || showBar) && <div className="ed-tl-bar">
            <div className="ed-tbs">
                <Tool icon={Undo2} label="Undo" title="Undo (Ctrl+Z)" disabled={!tools.canUndo} onClick={tools.undo} />
                <Tool icon={Redo2} label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!tools.canRedo} onClick={tools.redo} />
                <i className="sep" />
                <Tool icon={Scissors} label="Split" title="Split at playhead (S)" disabled={!tools.canSplit} onClick={tools.split} />
                <Tool icon={Copy} label="Copy" title="Copy (Ctrl+C)" disabled={!tools.canDup} onClick={tools.copy} />
                <Tool icon={ClipboardPaste} label="Paste" title="Paste at playhead (Ctrl+V)" disabled={!tools.hasClip} onClick={tools.paste} />
                <Tool icon={CopyPlus} label="Duplicate" title="Duplicate (Ctrl+D)" disabled={!tools.canDup} onClick={tools.dup} />
                <Tool icon={tools.hidden ? EyeOff : Eye} label={tools.hidden ? 'Show' : 'Hide'} title="Show / hide the selected layer" disabled={!tools.hasLayer} on={tools.hidden} onClick={tools.hide} />
                <Tool icon={Trash2} label="Delete" title="Delete (Del)" disabled={!tools.canDup} onClick={tools.del} />
                <Tool icon={Magnet} label="Main track" title="Magnetic photo track: no gaps, drag a photo past another to reorder" on={magnetOn} onClick={onMagnet} />
                <Tool icon={MousePointerClick} label="Multi-select" title="Tap clips to add them to the selection (or hold Ctrl / Shift)" on={multiMode} onClick={() => setMultiMode(m => !m)} />
                <i className="sep" />
                <button className="ed-tb" title="Previous keyframe (Q)" disabled={!tools.key.enabled} onClick={() => tools.key.jump(-1)}><ChevronLeft size={15} /></button>
                <Tool icon={Diamond} label={tools.key.here ? 'Remove key' : 'Add key'} title={`${tools.key.here ? 'Remove the keyframe at the playhead' : 'Add a keyframe at the playhead'} for “${tools.key.trackLabel}” (K)`} on={tools.key.here} disabled={!tools.key.enabled} onClick={tools.key.toggle} />
                <button className="ed-tb" title="Next keyframe (E)" disabled={!tools.key.enabled} onClick={() => tools.key.jump(1)}><ChevronRight size={15} /></button>
                <Tool icon={Trash2} label="Delete key" title="Delete the selected keyframe (Del)" disabled={!tools.key.canDelete} onClick={tools.key.del} />
            </div>
            <div className="ed-zoom">
                <span className="time">{fmtTime(time)}</span>
                <button className="ed-tb" title="Zoom out" onClick={() => setPps(clamp(pps / 1.4, MIN_PPS, MAX_PPS))}><ZoomOut size={15} /></button>
                <input type="range" min={MIN_PPS} max={MAX_PPS} value={pps} onChange={e => setPps(+e.target.value)} title="Zoom (Ctrl + mouse wheel)" />
                <button className="ed-tb" title="Zoom in" onClick={() => setPps(clamp(pps * 1.4, MIN_PPS, MAX_PPS))}><ZoomIn size={15} /></button>
                <button className="ed-tb" title="Fit the whole video" onClick={fit}><Maximize2 size={14} /></button>
            </div>
        </div>}
        {picked.length > 1 && <div className="ed-selbar" role="toolbar" aria-label="Selected clips">
            <b>{picked.length} selected</b>
            {ALIGN.map(([mode, name, tip]) => <button key={mode} className="ed-ib" title={tip} onClick={() => onAlign(mode)}>{name}</button>)}
            <button className="ed-ib" title="Delete and close the gap (Shift+Delete)" onClick={onRipple}>Ripple delete</button>
            <button className="ed-ib" title="Deselect (Esc)" onClick={() => setSel(null)}>Deselect</button>
        </div>}
        <div className="ed-tl-scroll" ref={scroller} onScroll={() => { if (auto.current) auto.current = false; else hands.current = Date.now(); }}>
            <div ref={content} onDragOver={dragOver} onDrop={dropFx} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setDrop(null); }} style={{ width: LABEL + Math.max(width, ...(project.audioClips ?? []).map(c => c.end * pps)) + 40, position: 'relative', minHeight: '100%' }}>
                <div className="ed-row ed-ruler" style={{ height: 26 }}>
                    <div className="ed-label" style={{ width: LABEL }} />
                    <div className="ed-lane" style={{ width }} ref={ruler} onPointerDown={seek}>
                        {ticks.map(({ t, big }) => <span key={t} className={'ed-tick' + (big ? ' big' : '')} style={{ left: t * pps }}>{big ? tickLabel(t) : ''}</span>)}
                    </div>
                </div>
                <AudioRows onAdd={onAddMusic} project={project} buffer={audioBuffer} peaks={peaks} pps={pps} label={LABEL} setTime={setTime} sel={sel} setSel={setSel} commit={commit} begin={begin} end={end} edges={() => snapPoints([{ kind: 'audio' }])} seek={pressEmpty} picked={picked} pressClip={pressClip} />
                <SoundRows onAdd={onAddMusic} project={project} buffers={buffers} pps={pps} label={LABEL} picked={picked} setSel={setSel} commit={commit} begin={begin} end={end} edges={(i) => snapPoints([{ kind: 'sound', i }])} seek={pressEmpty} pressClip={pressClip} />
                {rows.filter(r => open[r.kind] || r.kind === 'image' || rows.find(x => x.kind === r.kind) === r || r.clips.some(c => has(picked, c) || (sel?.kind === c.kind && sel.i === c.i))).map(r => {
                    const Icon = ICONS[r.kind] ?? Shapes, extra = r.kind !== 'image' && rows.find(x => x.kind === r.kind) === r ? rows.filter(x => x.kind === r.kind).length - 1 : 0;
                    const selClip = r.clips.find(c => sel && sel.kind === c.kind && sel.i === c.i);
                    const layer = selClip ? (selClip.kind === 'scene' ? project.scene : getLayer(project, selClip)) : null;
                    const tracks = selClip ? (selClip.kind === 'scene' ? SCENE_TRACKS : KINDS[selClip.kind].tracks) : [];
                    const off = selClip && selClip.kind !== 'scene' ? selClip.start : 0;
                    const keysOf = (k) => layer?.[k] ?? [];
                    const RowIcon = r.key.startsWith('image:o') ? PictureInPicture2 : Icon;
                    const h = !mini ? ROW : r.key === 'image:0' || recent.includes(r.key) ? 50 : 18;
                    return (<div key={r.key} className={'ed-row' + (selClip ? ' sel' : '') + (h < 30 ? ' thin' : '')} style={{ height: h }}>
                        <div className="ed-label" style={{ width: LABEL }} title={r.label}>{r.kind === 'scene' ? <RowIcon size={14} color={colorOf(r.kind)} aria-label={r.label} />
                                : <button className="ed-more" title={`Add ${r.kind}`} aria-label={`Add ${r.kind}`} onClick={() => onAddKind(r.kind)}><RowIcon size={14} color={colorOf(r.kind)} /><b>+</b></button>}
                            {extra > 0 && <button className="ed-more" aria-expanded={!!open[r.kind]} aria-label={`${open[r.kind] ? 'Collapse' : 'Expand'} ${r.kind} rows`} onClick={() => setOpen(o => ({ ...o, [r.kind]: !o[r.kind] }))}>{open[r.kind] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>}
                            {r.clips.every(c => c.kind !== 'scene' && !c.beat) && <button className={'ed-eye' + (rowHidden(r) ? ' off' : '')} title={rowHidden(r) ? 'Show this track' : 'Hide this track'} aria-label={(rowHidden(r) ? 'Show ' : 'Hide ') + r.label} onClick={() => toggleRow(r)}>{rowHidden(r) ? <EyeOff size={13} /> : <Eye size={13} />}</button>}</div>
                        <div className="ed-lane" style={{ width }} onPointerDownCapture={() => touch(r.key)} onPointerDown={pressEmpty}>
                            {r.clips.map(c => {
                                const on = has(picked, c) || (sel && sel.kind === c.kind && sel.i === c.i), col = colorOf(c.kind);
                                if (c.beat) return (project.beats ?? []).map(b => <span key={c.i + '-' + b} className={'ed-beat' + (on ? ' on' : '') + (time >= b ? ' hit' : '')} style={{ left: b * pps, background: col }} onPointerDown={e => dragClip(e, c, 'move')} />);
                                const thumb = c.kind === 'image' ? thumbs[c.slot] : null;
                                return (<div key={c.kind + c.i} data-item={c.kind === 'scene' ? undefined : `${c.kind}:${c.i}`} className={'ed-clip' + (on ? ' sel' : '') + (c.hidden ? ' hid' : '')} title={c.label}
                                    style={{ left: c.start * pps, width: Math.max(10, (c.end - c.start) * pps), '--c': col, cursor: c.kind === 'scene' ? 'pointer' : 'grab' }}
                                    onPointerDown={e => dragClip(e, c, 'move')} onDoubleClick={() => setTime(clamp(c.start, 0, lastT))}>
                                    {thumb && <span className="ed-clip-img" style={{ backgroundImage: `url(${thumb})` }} />}
                                    <span className="ed-clip-t">{c.label}</span>
                                    {c.kind !== 'scene' && <><b className="ed-h l" onPointerDown={e => dragClip(e, c, 'l')} /><b className="ed-h r" onPointerDown={e => dragClip(e, c, 'r')} /><em className="ed-dur">{(c.end - c.start).toFixed(1)}s</em></>}
                                </div>);
                            })}
                            {r.kind === 'image' && cuts.filter(c => r.clips.some(x => x.i === c.a) && !(sel?.kind === 'image' && (sel.i === c.a || sel.i === c.b))).map(c => <button key={`cut${c.a}-${c.b}`} data-cut={`${c.a}-${c.b}`}
                                className={'ed-cut' + (c.id ? ' has' : '') + ((activeCut && activeCut.a === c.a && activeCut.b === c.b) || (drop?.cut?.a === c.a && drop.cut.b === c.b) ? ' on' : '')}
                                style={{ left: c.t * pps }} title={c.id ? `Transition: ${c.id}` : 'Add a transition'} aria-label={c.id ? `Transition ${c.id}` : 'Add a transition'}
                                onPointerDown={e => e.stopPropagation()} onClick={() => onCut(c)} />)}
                            {selClip && tracks.map(tr => tr.k !== trackKey && keysOf(tr.k).map((k, i) => <span key={tr.k + i} className="ed-dot" title={`${tr.l} · ${k.t.toFixed(2)}s — click to edit this track`} style={{ left: (off + k.t) * pps }}
                                onPointerDown={e => { e.stopPropagation(); e.preventDefault(); pickKey(selClip, tr.k, i); setTime(clamp(off + k.t, 0, lastT)); }} />))}
                            {selClip && keysOf(trackKey).map((k, i) => {
                                const isSel = !!selKey && selKey.kind === selClip.kind && selKey.i === selClip.i && selKey.track === trackKey && selKey.idx === i;
                                return <span key={'k' + i} className={'ed-key' + (isSel ? ' sel' : '')} title={`${k.t.toFixed(2)}s · ${(+k.v).toFixed(2)} — drag to move, Del or right-click to delete`} style={{ left: (off + k.t) * pps }}
                                    onPointerDown={e => dragKey(e, selClip, i, off)} onContextMenu={e => { e.preventDefault(); e.stopPropagation(); tools.key.delAt({ kind: selClip.kind, i: selClip.i, track: trackKey, idx: i }); }} />;
                            })}
                        </div>
                    </div>);
                })}
                <div className="ed-tl-end" style={{ left: LABEL + width }} />
                {snapAt != null && <div className="ed-snap" style={{ left: LABEL + snapAt * pps }} />}
                {box && <div className="ed-marquee" style={box} />}
                {drop && <div className="ed-snap" style={{ left: LABEL + drop.time * pps }} />}
                <div className="ed-playhead" style={{ left: LABEL + time * pps }}><b onPointerDown={seek} /></div>
            </div>
        </div>
    </div>);
}
