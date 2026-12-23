import { getLayer } from './ops';

const peak = (o) => (Array.isArray(o) ? Math.max(0, ...o.map(p => p.v)) : o ?? 1);

/** One slider for any visual layer. A fading (keyframed) layer keeps its fade and is scaled as a whole. */
export default function OpacitySlider({ sel, layer, commit }) {
    const value = Math.min(1, peak(layer.opacity));
    const set = (v) => commit(d => {
        const l = getLayer(d, sel), old = peak(l.opacity);
        l.opacity = Array.isArray(l.opacity) && old > 0 ? l.opacity.map(p => ({ ...p, v: +(p.v * v / old).toFixed(3) })) : v;
    }, `opacity-${sel.kind}-${sel.i}`);
    return <label className="ts-r"><span>Opacity<b>{Math.round(value * 100)}%</b></span><input type="range" min={0.05} max={1} step={0.01} value={value} onChange={e => set(+e.target.value)}/></label>;
}
