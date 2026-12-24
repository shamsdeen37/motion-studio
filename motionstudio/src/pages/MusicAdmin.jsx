import { useEffect, useState } from 'react';
import { KEY } from './adminApi';
import { extractWithFfmpeg } from '../audio/extract';

const URL_ = (import.meta.env?.VITE_MUSIC_URL ?? '').replace(/\/$/, '');
const api = async (path, options = {}) => {
    const r = await fetch(`${URL_}${path}`, { ...options, headers: { Authorization: `Bearer ${sessionStorage.getItem(KEY)}` } });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error ?? `Request failed (${r.status})`);
    return data;
};
const save = (change) => api('/index', { method: 'POST', body: JSON.stringify(change) });
const seconds = (file) => new Promise((res, rej) => {
    const a = new Audio(), u = URL.createObjectURL(file);
    a.onloadedmetadata = () => { URL.revokeObjectURL(u); res(+a.duration.toFixed(2)); };
    a.onerror = () => { URL.revokeObjectURL(u); rej(new Error(`${file.name} is not a readable audio file`)); };
    a.src = u;
});
const newId = (name) => `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'song'}-${crypto.randomUUID().slice(0, 8)}`;
// 128 kbps MP3. A file that is already an MP3 of about that size is left alone, so it is not encoded twice.
async function compress(file) {
    const duration = await seconds(file), mp3 = /\.mp3$/i.test(file.name);
    if (mp3 && file.size * 8 / duration <= 140_000) return { blob: file, duration };
    const blob = await extractWithFfmpeg(file, { format: 'mp3', bitrate: '128k' });
    return { blob: mp3 && blob.size >= file.size ? file : blob, duration };
}
const tagsOf = (t) => String(t).split(',').map(x => x.trim()).filter(Boolean);

export default function MusicAdmin() {
    const [songs, setSongs] = useState([]), [queue, setQueue] = useState([]), [mood, setMood] = useState(''), [license, setLicense] = useState('');
    const [q, setQ] = useState(''), [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [edit, setEdit] = useState(null), [playing, setPlaying] = useState('');
    useEffect(() => { fetch(`${URL_}/index.json`, { cache: 'no-store' }).then(r => r.json()).then(setSongs).catch(() => setMsg('Could not load songs. Check VITE_MUSIC_URL.')); }, []);

    const run = async (fn) => { setBusy(true); setMsg(''); try { await fn(); } catch (e) { setMsg(e.message); } setBusy(false); };
    const pick = (files) => run(async () => {
        const items = [];
        for (const file of files) {
            setMsg(`Compressing ${file.name}…`);
            const { blob, duration } = await compress(file);
            if (blob.size > 5_000_000) throw new Error(`${file.name} is still over 5 MB. Trim it first.`);
            const name = file.name.replace(/\.[^.]+$/, '');
            items.push({ file: blob, id: newId(name), name, duration, size: blob.size, before: file.size });
        }
        setQueue(p => [...p, ...items]); setMsg('');
    });
    const upload = () => run(async () => {
        if (!license.trim()) throw new Error('Enter the licence first.');
        const add = [];
        for (const [i, { file, before, ...s }] of queue.entries()) {
            setMsg(`Uploading ${i + 1}/${queue.length}…`);
            await api(`/file/${s.id}`, { method: 'PUT', body: file });
            add.push({ ...s, mood, license, tags: tagsOf(s.tags ?? '') });
        }
        setSongs(await save({ add })); setQueue([]); setMsg(`Added ${add.length} songs.`);
    });
    const patchQueue = (id, p) => setQueue(l => l.map(s => (s.id === id ? { ...s, ...p } : s)));
    const s = q.trim().toLowerCase(), shown = songs.filter(x => !s || `${x.name} ${x.mood} ${x.tags.join(' ')}`.toLowerCase().includes(s));
    const used = songs.reduce((n, x) => n + x.size, 0);

    return (<div>
        <h3>Music ({songs.length} songs, {(used / 1e6).toFixed(0)} MB of 1000 MB)</h3>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input type="file" accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg" multiple disabled={busy} onChange={e => { pick([...e.target.files]); e.target.value = ''; }}/>
            <input className="in" placeholder="Mood (love, birthday…)" value={mood} onChange={e => setMood(e.target.value)}/>
            <input className="in" placeholder="Licence (required)" value={license} onChange={e => setLicense(e.target.value)}/>
        </div>
        {queue.map(x => (<div key={x.id} style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <input className="in" aria-label="Name" value={x.name} onChange={e => patchQueue(x.id, { name: e.target.value })}/>
            <input className="in" placeholder="Tags, comma separated" value={x.tags ?? ''} onChange={e => patchQueue(x.id, { tags: e.target.value })}/>
            <small>{Math.round(x.duration)}s · {Math.round(x.before / 1000)} → {Math.round(x.size / 1000)} KB</small>
            <button className="btn ghost sm" disabled={busy} onClick={() => setQueue(l => l.filter(y => y.id !== x.id))}>Remove</button>
        </div>))}
        {queue.length > 0 && <button className="btn sm" style={{ marginTop: 8 }} disabled={busy} onClick={upload}>Upload {queue.length}</button>}
        {msg && <p role="status">{msg}</p>}

        <input className="in" style={{ width: '100%', margin: '16px 0 8px' }} placeholder="Search songs" value={q} onChange={e => setQ(e.target.value)}/>
        {shown.slice(0, 50).map(x => (<div key={x.id} style={{ display: 'flex', gap: 8, marginBottom: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {edit?.id === x.id ? <>
                <input className="in" aria-label="Name" value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })}/>
                <input className="in" aria-label="Mood" value={edit.mood} onChange={e => setEdit({ ...edit, mood: e.target.value })}/>
                <input className="in" aria-label="Tags" value={edit.tags} onChange={e => setEdit({ ...edit, tags: e.target.value })}/>
                <button className="btn sm" disabled={busy || !edit.name.trim()} onClick={() => run(async () => { setSongs(await save({ update: [{ ...edit, tags: tagsOf(edit.tags) }] })); setEdit(null); })}>Save</button>
                <button className="btn ghost sm" onClick={() => setEdit(null)}>Cancel</button>
            </> : <>
                <b>{x.name}</b><small>{x.mood || 'no mood'} · {Math.round(x.duration)}s</small>
                <button className="btn ghost sm" onClick={() => setPlaying(p => (p === x.id ? '' : x.id))}>{playing === x.id ? 'Stop' : 'Play'}</button>
                <button className="btn ghost sm" onClick={() => setEdit({ ...x, tags: x.tags.join(', ') })}>Edit</button>
                <button className="btn ghost sm" disabled={busy} onClick={() => confirm(`Delete “${x.name}”? Templates using it will lose their sound.`) && run(async () => setSongs(await save({ remove: [x.id] })))}>Delete</button>
                {playing === x.id && <Preview id={x.id}/>}
            </>}
        </div>))}
    </div>);
}

// plays from a downloaded copy, which also works on iPhone
function Preview({ id }) {
    const [src, setSrc] = useState('');
    useEffect(() => {
        let u = '', gone = false;
        fetch(`${URL_}/file/${id}`).then(r => r.blob()).then(b => { if (!gone) setSrc(u = URL.createObjectURL(b)); });
        return () => { gone = true; if (u) URL.revokeObjectURL(u); };
    }, [id]);
    return src ? <audio src={src} controls autoPlay/> : <small>Loading…</small>;
}
