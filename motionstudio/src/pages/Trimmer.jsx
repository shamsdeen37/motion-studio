import { useEffect, useRef, useState } from 'react';
import { cutBuffer } from '../audio/cut';

const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

/** Waveform with two cut handles, fades and volume. edit = { start, end, fadeIn, fadeOut, volume } */
export default function Trimmer({ buffer, edit, onChange }) {
    const canvas = useRef(null), ctx = useRef(null), source = useRef(null), drag = useRef(null);
    const [playing, setPlaying] = useState(false);
    const D = buffer.duration, { start, end } = edit;

    const stop = () => { if (source.current) { source.current.onended = null; source.current.stop(); source.current = null; } setPlaying(false); };
    useEffect(() => () => { source.current?.stop(); ctx.current?.close(); }, []);
    const play = () => { // plays exactly what will be saved
        if (playing) return stop();
        ctx.current ??= new (window.AudioContext || window.webkitAudioContext)();
        ctx.current.resume();
        const s = ctx.current.createBufferSource();
        s.buffer = cutBuffer(buffer, edit); s.connect(ctx.current.destination); s.onended = () => setPlaying(false); s.start();
        source.current = s; setPlaying(true);
    };

    useEffect(() => {
        const c = canvas.current, g = c.getContext('2d'), w = c.width, h = c.height, data = buffer.getChannelData(0), step = Math.max(1, Math.floor(data.length / w));
        g.clearRect(0, 0, w, h);
        for (let x = 0; x < w; x += 4) {
            let peak = 0;
            for (let i = x * step; i < Math.min(data.length, (x + 4) * step); i += 16) peak = Math.max(peak, Math.abs(data[i]));
            const t = (x / w) * D, bar = Math.max(2, peak * (h - 8));
            g.fillStyle = t >= start && t <= end ? '#8B5CF6' : '#3a3a4c';
            g.fillRect(x, (h - bar) / 2, 3, bar);
        }
        g.fillStyle = '#EC4899';
        for (const t of [start, end]) g.fillRect(Math.min(w - 6, Math.max(0, (t / D) * w - 3)), 0, 6, h);
    }, [buffer, start, end, D]);

    const set = (patch) => { stop(); onChange({ ...edit, ...patch }); };
    const move = (e) => {
        if (!drag.current) return;
        const r = canvas.current.getBoundingClientRect(), t = +Math.min(D, Math.max(0, ((e.clientX - r.left) / r.width) * D)).toFixed(2);
        set(drag.current === 'start' ? { start: Math.min(t, end - 0.5) } : { end: Math.max(t, start + 0.5) });
    };
    const down = (e) => {
        const r = canvas.current.getBoundingClientRect(), t = ((e.clientX - r.left) / r.width) * D;
        drag.current = Math.abs(t - start) < Math.abs(t - end) ? 'start' : 'end';
        canvas.current.setPointerCapture(e.pointerId); move(e);
    };
    const slider = (label, key, min, max, step, show) => (<label className="mu-slider"><span>{label}<b>{show}</b></span>
        <input type="range" min={min} max={max} step={step} value={edit[key]} onChange={e => set({ [key]: +e.target.value })}/></label>);

    return (<div className="mu-trim">
        <canvas ref={canvas} width={1000} height={100} onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}/>
        <div className="mu-row">
            <button type="button" className="btn sm" onClick={play}>{playing ? '■ Stop' : '▶ Play cut'}</button>
            <span>{fmt(start)} – {fmt(end)} <b>({(end - start).toFixed(1)}s)</b></span>
        </div>
        <div className="mu-grid">
            {slider('Start', 'start', 0, Math.max(0, +(end - 0.5).toFixed(2)), 0.1, fmt(start))}
            {slider('End', 'end', +(start + 0.5).toFixed(2), D, 0.1, fmt(end))}
            {slider('Fade in', 'fadeIn', 0, 5, 0.1, `${edit.fadeIn}s`)}
            {slider('Fade out', 'fadeOut', 0, 5, 0.1, `${edit.fadeOut}s`)}
            {slider('Volume', 'volume', 0, 2, 0.05, `${Math.round(edit.volume * 100)}%`)}
        </div>
    </div>);
}
