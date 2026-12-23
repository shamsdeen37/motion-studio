import { useEffect, useRef } from 'react';
import { MASKS, maskClip } from '../engine/mask';

const NAMES = { circle: 'Circle', square: 'Square', rounded: 'Rounded', heart: 'Heart', star: 'Star', band: 'Mirror', diamond: 'Diamond', split: 'Split' };

/** Thumbnail drawn with the same clip the export uses, on the user's own photo. */
function Thumb({ photo, mask }) {
    const ref = useRef(null);
    useEffect(() => {
        const c = ref.current, g = c?.getContext('2d');
        if (!g) return;
        g.clearRect(0, 0, c.width, c.height);
        g.save();
        maskClip(g, mask, 0, 0, c.width, c.height);
        if (photo) {
            const k = Math.max(c.width / photo.width, c.height / photo.height), w = photo.width * k, h = photo.height * k;
            g.drawImage(photo, (c.width - w) / 2, (c.height - h) / 2, w, h);
        } else {
            const f = g.createLinearGradient(0, 0, c.width, c.height);
            f.addColorStop(0, '#ff9a9e'); f.addColorStop(1, '#6a3093');
            g.fillStyle = f; g.fillRect(0, 0, c.width, c.height);
        }
        g.restore();
    }, [photo, mask]);
    return <canvas ref={ref} width={96} height={128}/>;
}

const SLIDERS = [['size', 'Size', 0.1, 2, 0.8], ['w', 'Width', 0.2, 3, 1], ['h', 'Height', 0.2, 3, 1], ['x', 'Left / right', -0.5, 0.5, 0], ['y', 'Up / down', -0.5, 0.5, 0], ['rot', 'Rotate', -180, 180, 0], ['round', 'Corners', 0, 1, 0.3], ['feather', 'Feather', 0, 1, 0]];

export default function MaskPanel({ mask: m, photo, onChange }) {
    const patch = (p) => onChange({ size: 0.8, ...m, ...p }, `mask-${Object.keys(p)}`);
    const tile = (id, name, preview) => <button key={name} className={'lk' + ((m?.shape ?? null) === id ? ' on' : '')} onClick={() => (id ? patch({ shape: id }) : onChange(null))}>
        <span className="lk-img"><Thumb photo={photo} mask={preview}/></span><span className="lk-n">{name}</span></button>;
    return (<div>
        <div className="lk-row">{tile(null, 'None', null)}{MASKS.map(s => tile(s, NAMES[s], { shape: s, size: 0.9 }))}</div>
        {m && <>
            {SLIDERS.filter(([k]) => k !== 'round' || m.shape === 'rounded').map(([k, label, min, max, def]) =>
                <label key={k} className="ts-r"><span>{label}<b>{Math.round((m[k] ?? def) * 100) / 100}</b></span>
                    <input type="range" min={min} max={max} step={k === 'rot' ? 1 : 0.01} value={m[k] ?? def} onChange={e => patch({ [k]: +e.target.value })}/></label>)}
            <div className="ed-chips">
                <button className={m.invert ? 'on' : ''} aria-pressed={!!m.invert} onClick={() => patch({ invert: !m.invert })}>Invert</button>
                <button onClick={() => onChange({ shape: m.shape, size: 0.8 })}>Reset</button>
            </div>
        </>}
    </div>);
}
