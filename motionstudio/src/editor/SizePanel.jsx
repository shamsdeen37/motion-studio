import { SIZES, resizeProject } from './resize';

export default function SizePanel({ project: p, original, commit }) {
    const list = SIZES.some(s => s[2] === original.width && s[3] === original.height) ? SIZES : [['Original', 'Template', original.width, original.height], ...SIZES];
    return (<div className="sz">{list.map(([ratio, name, w, h]) => {
        const on = p.width === w && p.height === h;
        return (<button key={ratio} className={on ? 'on' : ''} aria-pressed={on} onClick={() => { if (!on) commit(d => resizeProject(d, w, h)); }}>
            <span className="sz-box"><i style={{ aspectRatio: `${w} / ${h}`, [w > h ? 'width' : 'height']: '100%' }}/></span><b>{ratio}</b><small>{name}</small></button>);
    })}</div>);
}
