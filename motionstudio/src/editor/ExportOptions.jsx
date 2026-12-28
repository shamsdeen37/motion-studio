const RES = [[480, '480p'], [720, '720p'], [1080, '1080p'], [1440, '2K'], [2160, '4K']];
const FPS = [24, 25, 30, 50, 60];

export default function ExportOptions({ project: p, value, onChange, onCover }) {
    const res = value.res ?? Math.min(p.width, p.height), fps = value.fps ?? p.fps;
    const chips = (list, cur, key) => <div className="ed-chips">{list.map(([v, n]) => <button key={v} className={cur === v ? 'on' : ''} aria-pressed={cur === v} onClick={() => onChange({ ...value, [key]: v })}>{n}</button>)}</div>;
    return (<>
        <button className="btn ghost sm" onClick={()=>onChange({...value,res:720,fps:30})}>Low memory · 720p at 30 fps</button>
        <p className="ed-hint">Resolution</p>{chips(RES, res, 'res')}
        <p className="ed-hint">Frames per second</p>{chips(FPS.map(f => [f, `${f}`]), fps, 'fps')}
        {res > Math.min(p.width, p.height) && <p className="ed-hint">Larger than the project: the file is bigger but no sharper.</p>}
        <button className="btn ghost sm" onClick={onCover}>Save this frame as cover image</button>
    </>);
}
