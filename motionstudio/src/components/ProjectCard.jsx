import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { loadAudio as loadFile } from '../audio/store';
import { draw, FRESH } from '../photo/render';
import './projects.css';

/** Saved preview if there is one, else the first picture of the project. Photo projects are redrawn with their edits. */
function Thumb({ rec }) {
    const cv = useRef(null), [url, setUrl] = useState(rec.thumb ?? null);
    const photo = rec.kind === 'photo', key = rec.files?.images?.[rec.edited ? 1 : 0]?.key;
    useEffect(() => {
        let on = true, made = null;
        if ((!photo && rec.thumb) || !key) return;
        (async () => {
            const file = await loadFile(key);
            if (!file || !on) return;
            if (!photo) { made = URL.createObjectURL(file); setUrl(made); return; }
            const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
            if (on) draw(cv.current, bmp, rec.edited ? FRESH : rec.project, 360);
            bmp.close();
        })().catch(() => { });
        return () => { on = false; if (made) URL.revokeObjectURL(made); };
    }, [rec, photo, key]);
    if (photo) return <canvas ref={cv}/>;
    return url ? <img src={url} alt=""/> : <span>{rec.name.slice(0, 1).toUpperCase()}</span>;
}

export default function ProjectCard({ rec, to, detail, onRename, onDelete, onDownload }) {
    return (<article className="pcard">
        <Link to={to} className="pthumb" aria-label={`Open ${rec.name}`}><Thumb rec={rec}/></Link>
        <Link to={to} className="pname">{rec.name}</Link>
        <small>{detail ? `${detail} · ` : ''}{new Date(rec.updated).toLocaleString()}</small>
        <div className="pacts">
            <Link to={to} className="btn sm">Edit</Link>
            <button className="btn ghost sm" onClick={onRename}>Rename</button>
            {onDownload && <button className="btn ghost sm" onClick={onDownload}>JSON</button>}
            <button className="btn ghost sm" onClick={onDelete}>Delete</button>
        </div>
    </article>);
}
