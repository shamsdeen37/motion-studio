import { useEffect, useMemo, useRef, useState } from 'react';
import { draw, FRESH } from './render';
import { bestGrade, GRADE_STYLES, gradeIds } from './grades';

function Thumb({ base, id }) {
    const ref = useRef(null);
    useEffect(() => { draw(ref.current, base, { ...FRESH, grade: id && { id } }, 96); }, [base, id]);
    return <canvas ref={ref}/>;
}

export default function Templates({ bmp, s, commit }) {
    const [style, setStyle] = useState(s.grade?.id.split('|')[1] ?? 'Natural');
    const base = useMemo(() => { const c = document.createElement('canvas'); draw(c, bmp, { ...FRESH, rot: s.rot, flip: s.flip, crop: s.crop }, 120); return c; }, [bmp, s.rot, s.flip, s.crop]);
    const pick = (id, extra) => commit(d => { d.grade = id ? { id, strength: d.grade?.strength ?? 100 } : null; Object.assign(d, extra); });
    const best = () => { const id = bestGrade(base.getContext('2d').getImageData(0, 0, base.width, base.height).data); setStyle(id.split('|')[1]); pick(id, { enhance: true }); };
    const card = (id, name) => <button key={name} className={'pe-card' + ((s.grade?.id ?? null) === id ? ' on' : '')} onClick={() => pick(id)}><Thumb base={base} id={id}/><span>{name}</span></button>;
    return (<div className="pe-tpl">
        <div className="pe-row"><button className="pe-magic" onClick={best}>Best for this photo</button>
            {GRADE_STYLES.map(x => <button key={x} className={x === style ? 'on' : ''} onClick={() => setStyle(x)}>{x}</button>)}</div>
        <div className="pe-row">{card(null, 'Original')}{gradeIds(style).map(id => card(id, id.split('|')[0]))}</div>
    </div>);
}
