import { Activity, Music } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { clipLen, fileTimeAt } from '../audio/audio';

const ROW = 46, THR_PX = 8;
const q = (v) => +(Math.round(v * 100) / 100).toFixed(2);
const near = (v, list, thr) => list.reduce((b, p) => (Math.abs(p - v) < thr && (b == null || Math.abs(p - v) < Math.abs(b - v)) ? p : b), null);

export function Wave({ peaks, cfg, buffer, w }) {
    const ref = useRef(null);
    useEffect(() => {
        const c = ref.current; if (!c) return;
        const ctx = c.getContext('2d'), h = c.height;
        ctx.clearRect(0, 0, c.width, h);
        if (!peaks || !buffer) return;
        const per = peaks.length / buffer.duration, len = clipLen(cfg);
        ctx.fillStyle = '#ffffffcc';
        for (let x = 0; x < c.width; x++) {
            const i0 = Math.floor(fileTimeAt(cfg, (x / c.width) * len) * per), i1 = Math.max(i0 + 1, Math.floor(fileTimeAt(cfg, ((x + 1) / c.width) * len) * per));
            let m = 0; for (let i = i0; i < i1 && i < peaks.length; i++) { const v = peaks[cfg.reverse ? peaks.length - 1 - i : i]; if (v > m) m = v; }
            const bh = Math.max(1, m * (h - 4) * Math.min(1.5, cfg.volume ?? 1));
            ctx.fillRect(x, (h - bh) / 2, 1, bh);
        }
    }, [peaks, buffer, cfg.trimStart, cfg.trimEnd, cfg.volume, cfg.reverse, w]);
    return <canvas ref={ref} width={Math.min(8000, Math.max(1, Math.round(w)))} height={ROW - 12} style={{ width: w, height: ROW - 12, pointerEvents: 'none' }} />;
}

/** Music clip with waveform (drag to move, drag the edges to trim) and the beat-marker lane. One drag = one undo step. */
export default function AudioRows({ project, buffer, peaks, pps, label, setTime, sel, setSel, commit, begin, end, edges, seek, picked = [], pressClip, onAdd }) {
    const a = project.audio, beats = project.beats ?? [];
    if (!a && !beats.length) return null;
    const width = project.duration * pps, len = a ? clipLen(a) : 0, selected = sel?.kind === 'audio' || picked.some(p => p.kind === 'audio');

    function drag(e, mode) {
        if (e.button !== 0) return;
        if (mode === 'move') { pressClip(e, { kind: 'audio' }); return; } // shares group dragging with the other clips
        e.stopPropagation(); e.preventDefault(); setSel({ kind: 'audio' });
        const x0 = e.clientX, s0 = a.start, ts0 = a.trimStart, te0 = a.trimEnd ?? a.fileDuration, cand = edges(), thr = THR_PX / pps;
        begin();
        const move = (ev) => {
            const dt = (ev.clientX - x0) / pps;
            commit(d => {
                const A = d.audio;
                if (mode === 'l') { const k = Math.min(Math.max(-s0, -ts0, dt), te0 - ts0 - 0.1); A.trimStart = q(ts0 + k); A.start = q(s0 + k); } // the sound stays where it was
                else { const snap = near(s0 + len + dt, cand, thr), d2 = snap == null ? dt : snap - s0 - len; A.trimEnd = q(Math.min(a.fileDuration, Math.max(ts0 + 0.1, te0 + d2))); }
            });
        };
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); end(); };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    }
    function laneDown(e) { // click on the beat lane = add a beat
        const r = e.currentTarget.getBoundingClientRect(), t = Math.max(0, Math.min(project.duration, q((e.clientX - r.left) / pps)));
        commit(d => { d.beats = [...new Set([...(d.beats ?? []), t])].sort((x, y) => x - y); });
    }
    return (<>
        {a && <div className={'ed-row' + (selected ? ' sel' : '')} style={{ height: selected ? ROW : 20 }} data-slim={selected ? undefined : ''}>
            <div className="ed-label" style={{ width: label }} title={a.name} onClick={() => setSel({ kind: 'audio' })}><button className="ed-more" aria-label="Add music" onClick={(e) => { e.stopPropagation(); onAdd(); }}><Music size={14} color="#10b981" /><b>+</b></button></div>
            <div className="ed-lane" style={{ width }} onPointerDown={seek}>
                <div data-item="audio:0" className={'ed-clip ed-audio' + (selected ? ' sel' : '')} style={{ left: a.start * pps, width: Math.max(10, len * pps), '--c': '#10b981', cursor: 'grab' }} onPointerDown={e => drag(e, 'move')}>
                    <Wave peaks={peaks} cfg={a} buffer={buffer} w={Math.max(10, len * pps)} />
                    <b className="ed-h l" onPointerDown={e => drag(e, 'l')} /><b className="ed-h r" onPointerDown={e => drag(e, 'r')} />
                </div>
            </div>
        </div>}
        <div className="ed-row" style={{ height: 26 }}>
            <div className="ed-label" style={{ width: label }}><Activity size={14} color="#facc15" aria-label={`Beats: ${beats.length}`} /></div>
            <div className="ed-lane ed-beats" style={{ width }} onPointerDown={laneDown} title="Click to add a beat · Shift+click a marker to remove it">
                {beats.map(b => <span key={b} className="ed-beatm" style={{ left: b * pps }} onPointerDown={e => { e.stopPropagation(); if (e.shiftKey) commit(d => { d.beats = d.beats.filter(x => x !== b); }); else setTime(b); }} />)}
            </div>
        </div>
    </>);
}
