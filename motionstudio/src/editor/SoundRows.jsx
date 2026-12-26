import { useState } from 'react';
import { ChevronDown, ChevronRight, Music } from 'lucide-react';
import { peaks as makePeaks } from '../audio/audio';
import { toCfg } from '../audio/sounds';
import { Wave } from './AudioRow';
import { packLanes } from './ops';

const cache = new WeakMap();
const peaksOf = (b) => (b ? cache.get(b) ?? cache.set(b, makePeaks(b)).get(b) : null);
const r3 = (n) => +n.toFixed(3);

export default function SoundRows({ project, buffers, pps, label, picked, setSel, commit, begin, end, edges, seek, pressClip, onAdd }) {
    const [open, setOpen] = useState(true); // every music track is visible, like InShot
    const clips = (project.audioClips ?? []).map((c, i) => ({ c, i, kind: 'sound', start: c.start, end: c.end }));
    if (!clips.length) return null;
    const lanes = packLanes(clips);
    const editing = (n) => clips.some(x => x.lane === n && picked.some(p => p.kind === 'sound' && p.i === x.i));

    function trim(e, c, i, side) {
        if (e.button !== 0) return;
        e.stopPropagation(); e.preventDefault(); setSel({ kind: 'sound', i });
        const x0 = e.clientX, pts = edges(i), offset = c.offset ?? 0, sp = c.speed ?? 1; // timeline distance * speed = distance in the file
        begin();
        const move = (ev) => {
            let t = (side === 'l' ? c.start : c.end) + (ev.clientX - x0) / pps;
            if (!ev.altKey) t = pts.find(p => Math.abs(p - t) < 8 / pps) ?? t;
            commit(d => {
                const x = d.audioClips[i];
                if (side === 'l') { x.start = r3(Math.min(c.end - 0.05, c.loop ? c.start + (c.fileDuration - 0.05 - offset) / sp : Infinity, Math.max(c.start - offset, 0, t))); x.offset = r3(offset + (x.start - c.start) * sp); }
                else x.end = r3(Math.max(c.start + 0.05, Math.min(t, c.loop ? Infinity : c.start + (c.fileDuration - offset) / sp)));
            });
        };
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); end(); };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    }

    return Array.from({ length: lanes }, (_, n) => n > 0 && !open && !clips.some(x => x.lane === n && picked.some(p => p.kind === 'sound' && p.i === x.i)) ? null : <div key={n} className={'ed-row' + (editing(n) ? '' : ' slim')} style={{ height: editing(n) ? 40 : 20 }}>
        <div className="ed-label" style={{ width: label }}><button className="ed-more" aria-label="Add music" onClick={onAdd}><Music size={14} color="#38bdf8" /><b>+</b></button>
            {n === 0 && lanes > 1 && <button className="ed-more" aria-expanded={open} aria-label={open ? 'Collapse sound rows' : 'Expand sound rows'} onClick={() => setOpen(!open)}>{open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</button>}</div>
        <div className="ed-lane" style={{ width: project.duration * pps }} onPointerDown={seek}>
            {clips.filter(x => x.lane === n).map(({ c, i }) => {
                const w = Math.max(10, (c.end - c.start) * pps), on = picked.some(p => p.kind === 'sound' && p.i === i), b = buffers[c.src];
                return <div key={c.id} data-item={`sound:${i}`} title={b ? c.name : `${c.name} (file missing, add it again)`} className={'ed-clip ed-sound' + (on ? ' sel' : '') + (c.hidden ? ' hid' : '')}
                    style={{ left: c.start * pps, width: w, '--c': '#38bdf8', cursor: 'grab' }} onPointerDown={e => pressClip(e, { kind: 'sound', i })}>
                    {b && <Wave peaks={peaksOf(b)} buffer={b} cfg={toCfg(c)} w={w} />}
                    <span className="ed-clip-t">{b ? c.name : `⚠ ${c.name}`}{c.speed && c.speed !== 1 ? ` · ${c.speed}x` : ''}</span>
                    {c.fadeIn > 0 && <em className="ed-fade in" style={{ width: c.fadeIn * pps }} />}
                    {c.fadeOut > 0 && <em className="ed-fade out" style={{ width: c.fadeOut * pps }} />}
                    <b className="ed-h l" onPointerDown={e => trim(e, c, i, 'l')} /><b className="ed-h r" onPointerDown={e => trim(e, c, i, 'r')} />
                </div>;
            })}
        </div>
    </div>);
}
