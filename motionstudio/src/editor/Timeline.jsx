import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Diamond, Eye, EyeOff, Maximize2, Redo2, Scissors, Trash2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { KINDS, SCENE_TRACKS } from './schema';
import { buildLanes, getLayer } from './ops';
import { patchKey } from './tracks';
import AudioRows from './AudioRow';

const LABEL = 92, ROW = 42, MIN_PPS = 8, MAX_PPS = 400, MIN_CLIP = 0.05;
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
export default function Timeline({ project, time, setTime, sel, setSel, trackKey, setTrackKey, selKey, setSelKey, commit, begin, end, pps, setPps, thumbs = [], tools, audioBuffer, peaks }) {
    const scroller = useRef(null), ruler = useRef(null), frozen = useRef(null), pending = useRef(null), ppsRef = useRef(pps), timeRef = useRef(time);
    const [snapAt, setSnapAt] = useState(null), [, force] = useState(0);
    ppsRef.current = pps; timeRef.current = time;
    const dur = project.duration, fps = project.fps, width = dur * pps;
    const rows = buildLanes(project, frozen.current);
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
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => el.removeEventListener('wheel', onWheel);
    }, [setPps]);
    useLayoutEffect(() => { if (pending.current != null) { scroller.current.scrollLeft = Math.max(0, pending.current); pending.current = null; } }, [pps]);
    // keep the playhead on screen while playing / scrubbing
    useEffect(() => {
        const el = scroller.current, x = LABEL + time * ppsRef.current;
        if (x > el.scrollLeft + el.clientWidth - 24 || x < el.scrollLeft + LABEL) el.scrollLeft = Math.max(0, x - LABEL - 48);
    }, [time]);
    const fit = () => { const el = scroller.current; setPps(clamp((el.clientWidth - LABEL - 28) / dur, MIN_PPS, MAX_PPS)); el.scrollLeft = 0; };

    // ---- playhead
    function seek(e) {
        if (e.button !== 0) return;
        e.preventDefault();
        const left = ruler.current.getBoundingClientRect().left;
        const at = (ev) => setTime(clamp((ev.clientX - left) / ppsRef.current, 0, lastT));
        at(e);
        const up = () => { window.removeEventListener('pointermove', at); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', at); window.addEventListener('pointerup', up);
    }

    // ---- clips
    function snapPoints(skip) {
        const p = [0, dur, timeRef.current];
        for (const r of rows) for (const c of r.clips) if (!(c.kind === skip.kind && c.i === skip.i) && c.kind !== 'scene' && !c.beat) p.push(c.start, c.end);
        return p;
    }
    function dragClip(e, clip, mode) {
        if (e.button !== 0) return;
        e.stopPropagation(); e.preventDefault();
        setSel({ kind: clip.kind, i: clip.i });
        if (clip.kind === 'scene' || clip.beat) return;
        const L = getLayer(project, clip), isFx = clip.kind === 'effect';
        const s0 = isFx ? (L.start ?? 0) : L.start, e0 = isFx ? s0 + L.duration : L.end, len = e0 - s0, x0 = e.clientX, pts = snapPoints(clip);
        frozen.current = new Map(rows.flatMap(r => r.clips.map(c => [`${c.kind}:${c.i}`, +r.key.split(':')[1]])));
        begin();
        const move = (ev) => {
            const dt = (ev.clientX - x0) / ppsRef.current, th = 8 / ppsRef.current, free = ev.altKey;
            let ns = s0, ne = e0, sn = null;
            if (mode === 'move') {
                ns = s0 + dt;
                if (!free) {
                    const a = near(ns, pts, th), b = near(ns + len, pts, th);
                    if (a != null && (b == null || Math.abs(a - ns) <= Math.abs(b - ns - len))) { ns = a; sn = a; } else if (b != null) { ns = b - len; sn = b; }
                }
                ns = Math.max(0, ns); ne = ns + len;
            } else if (mode === 'l') {
                ns = s0 + dt; const a = free ? null : near(ns, pts, th); if (a != null) { ns = a; sn = a; }
                ns = clamp(ns, 0, e0 - MIN_CLIP);
            } else {
                ne = e0 + dt; const b = free ? null : near(ne, pts, th); if (b != null) { ne = b; sn = b; }
                ne = Math.max(s0 + MIN_CLIP, ne);
            }
            ns = q(ns); ne = mode === 'move' ? q(ns + len) : q(ne);
            setSnapAt(sn);
            commit(d => {
                const l = d[KINDS[clip.kind].list][clip.i];
                if (isFx) { l.start = ns; l.duration = +(ne - ns).toFixed(3); } else { l.start = ns; l.end = ne; }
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

    // ---- ruler ticks
    const majors = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120], major = majors.find(m => m * pps >= 70) ?? 120, minor = major / (major <= 0.5 ? 5 : major === 1 || major === 2 ? 4 : 5);
    const ticks = []; for (let t = 0, n = 0; t <= dur + 1e-6; n++, t = +(n * minor).toFixed(4)) ticks.push({ t, big: Math.abs(t / major - Math.round(t / major)) < 1e-6 });

    return (<div className="ed-tl">
        <div className="ed-tl-bar">
            <div className="ed-tbs">
                <Tool icon={Undo2} label="Undo" title="Undo (Ctrl+Z)" disabled={!tools.canUndo} onClick={tools.undo} />
                <Tool icon={Redo2} label="Redo" title="Redo (Ctrl+Shift+Z)" disabled={!tools.canRedo} onClick={tools.redo} />
                <i className="sep" />
                <Tool icon={Scissors} label="Split" title="Split at playhead (S)" disabled={!tools.canSplit} onClick={tools.split} />
                <Tool icon={Copy} label="Duplicate" title="Duplicate (Ctrl+D)" disabled={!tools.hasLayer} onClick={tools.dup} />
                <Tool icon={tools.hidden ? EyeOff : Eye} label={tools.hidden ? 'Show' : 'Hide'} title="Show / hide the selected layer" disabled={!tools.hasLayer} on={tools.hidden} onClick={tools.hide} />
                <Tool icon={Trash2} label="Delete" title="Delete (Del)" disabled={!tools.hasLayer} onClick={tools.del} />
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
        </div>
        <div className="ed-tl-scroll" ref={scroller}>
            <div style={{ width: LABEL + width + 40, position: 'relative', minHeight: '100%' }}>
                <div className="ed-row ed-ruler" style={{ height: 26 }}>
                    <div className="ed-label" style={{ width: LABEL }} />
                    <div className="ed-lane" style={{ width }} ref={ruler} onPointerDown={seek}>
                        {ticks.map(({ t, big }) => <span key={t} className={'ed-tick' + (big ? ' big' : '')} style={{ left: t * pps }}>{big ? tickLabel(t) : ''}</span>)}
                    </div>
                </div>
                <AudioRows project={project} buffer={audioBuffer} peaks={peaks} pps={pps} label={LABEL} setTime={setTime} sel={sel} setSel={setSel} commit={commit} begin={begin} end={end} edges={() => snapPoints({})} seek={seek} />
                {rows.map(r => {
                    const selClip = r.clips.find(c => sel && sel.kind === c.kind && sel.i === c.i);
                    const layer = selClip ? (selClip.kind === 'scene' ? project.scene : getLayer(project, selClip)) : null;
                    const tracks = selClip ? (selClip.kind === 'scene' ? SCENE_TRACKS : KINDS[selClip.kind].tracks) : [];
                    const off = selClip && selClip.kind !== 'scene' ? selClip.start : 0;
                    const keysOf = (k) => layer?.[k] ?? [];
                    return (<div key={r.key} className={'ed-row' + (selClip ? ' sel' : '')} style={{ height: ROW }}>
                        <div className="ed-label" style={{ width: LABEL }} title={r.label}><i style={{ background: colorOf(r.kind) }} />{r.label}</div>
                        <div className="ed-lane" style={{ width }} onPointerDown={seek}>
                            {r.clips.map(c => {
                                const on = sel && sel.kind === c.kind && sel.i === c.i, col = colorOf(c.kind);
                                if (c.beat) return (project.beats ?? []).map(b => <span key={c.i + '-' + b} className={'ed-beat' + (on ? ' on' : '')} style={{ left: b * pps, background: col }} onPointerDown={e => dragClip(e, c, 'move')} />);
                                const thumb = c.kind === 'image' ? thumbs[c.slot] : null;
                                return (<div key={c.kind + c.i} className={'ed-clip' + (on ? ' sel' : '') + (c.hidden ? ' hid' : '')} title={c.label}
                                    style={{ left: c.start * pps, width: Math.max(10, (c.end - c.start) * pps), '--c': col, cursor: c.kind === 'scene' ? 'pointer' : 'grab' }}
                                    onPointerDown={e => dragClip(e, c, 'move')} onDoubleClick={() => setTime(clamp(c.start, 0, lastT))}>
                                    {thumb && <span className="ed-clip-img" style={{ backgroundImage: `url(${thumb})` }} />}
                                    <span className="ed-clip-t">{c.label}</span>
                                    {c.kind !== 'scene' && <><b className="ed-h l" onPointerDown={e => dragClip(e, c, 'l')} /><b className="ed-h r" onPointerDown={e => dragClip(e, c, 'r')} /></>}
                                </div>);
                            })}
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
                <div className="ed-playhead" style={{ left: LABEL + time * pps }}><b onPointerDown={seek} /></div>
            </div>
        </div>
    </div>);
}
