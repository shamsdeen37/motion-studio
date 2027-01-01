import TrackLinks from './TrackLinks';
import {rights} from './soundtrack';
function Licence({value,change}){
 return <select className="in" aria-label="Music licence" value={value||''} onChange={e=>change(e.target.value)}>
 <option value="" disabled>Choose licence</option>
 {value&&!rights.includes(value)&&<option value={value}>{value}</option>}
 {rights.map(x=><option key={x}>{x}</option>)}</select>
}
import { useEffect, useState } from 'react';
import { API, KEY, can } from './adminApi';
import Sections from './Sections';
import { bufferToWav, extractWithFfmpeg } from '../audio/extract';
import { decodeFile } from '../audio/audio';
import { cutBuffer } from '../audio/cut';
import Trimmer from './Trimmer';
import './musicAdmin.css';
import { TagInput } from './TaxonomyPicker';
import { ALL_TAGS } from '../templates/taxonomyData';

const MUSIC_TAGS = ['love', 'romantic', 'sad', 'happy', 'mass', 'attitude', 'birthday', 'wedding', 'friendship', 'family', 'devotional', 'diwali', 'pongal', 'christmas', 'new year', 'ramzan', 'holi', 'patriotic', 'tamil', 'hindi', 'telugu', 'malayalam', 'english', 'instrumental', 'bgm', 'trending', 'beat', 'calm'];

const URL_ = (import.meta.env?.VITE_MUSIC_URL ?? '').replace(/\/$/, '');
const fileUrl = (s) => `${URL_}/file/${s.id}?v=${s.v ?? 0}`;
const api = async (base, path, options = {}) => {
    const token=sessionStorage.getItem(KEY);
    if(!token)throw Error('Sign in to use the music library.');
    const r = await fetch(`${base}${path}`, { ...options, redirect:'error', cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer', headers: { Authorization: `Bearer ${token}` } });
    const data = await r.json().catch(() => ({}));
    if(sessionStorage.getItem(KEY)!==token)throw Error('Session changed.');
    if (!r.ok) throw new Error(data.error ?? `Request failed (${r.status})`);
    return data;
};
const newId = (name) => `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'song'}-${crypto.randomUUID().slice(0, 8)}`;
const tagsOf = (t) => String(t ?? '').split(',').map(x => x.trim()).filter(Boolean);
const fresh = (buffer) => ({ start: 0, end: +buffer.duration.toFixed(2), fadeIn: 0, fadeOut: 0, volume: 1 });
const changed = (e, buffer) => e.start > 0 || e.end < +buffer.duration.toFixed(2) || e.fadeIn > 0 || e.fadeOut > 0 || e.volume !== 1;

/** The bytes to store: the untouched file when possible, otherwise the cut as a 128 kbps MP3. */
async function render(file, buffer, edit) {
    const small = /mpeg|mp3/.test(`${file.type} ${file.name ?? ''}`) && file.size * 8 / buffer.duration <= 140_000;
    if (small && !changed(edit, buffer)) return { blob: file, duration: +buffer.duration.toFixed(2) };
    const cut = cutBuffer(buffer, edit);
    return { blob: await extractWithFfmpeg(new File([bufferToWav(cut)], 'cut.wav', { type: 'audio/wav' }), { format: 'mp3', bitrate: '128k' }), duration: +cut.duration.toFixed(2) };
}

export default function MusicAdmin({ user, inline=false, onAdded, items=[], refresh }) {
    // Send privileged requests through the configured API.
    const base = `${API}/music-store`, canManage = can(user, 'music_manage');
    const saveList = (change) => api(base, '/index', { method: 'POST', body: JSON.stringify(change) });
    const putFile = (id, blob) => {
        if (blob.size > 5_000_000) throw new Error('Still over 5 MB. Cut it shorter.');
        return api(base, `/file/${id}`, { method: 'PUT', body: blob });
    };
    const [songs, setSongs] = useState([]), [queue, setQueue] = useState([]), [mood, setMood] = useState(''), [license, setLicense] = useState('');
    const [q, setQ] = useState(''), [filter, setFilter] = useState(''), [limit, setLimit] = useState(30);
    const [busy, setBusy] = useState(false), [msg, setMsg] = useState(''), [open, setOpen] = useState(null), [over, setOver] = useState(false);
    useEffect(() => { if(inline)return; fetch(`${URL_}/index.json`, { cache: 'no-store' }).then(r => r.json()).then(setSongs).catch(() => setMsg('Could not load songs. Check VITE_MUSIC_URL.')); }, []);

    const [pending, setPending] = useState([]);
    const loadPending = () => api(`${API}/music-store`, '/pending').then(d => setPending(d.items)).catch(e => setMsg(e.message));
    useEffect(() => { if(!inline)loadPending(); }, []);
    const decide = (s, what) => run(async () => {
        const list = await api(`${API}/music-store`, `/pending/${s.id}/${what}`, { method: 'POST' });
        if (Array.isArray(list)) setSongs(list);
        await loadPending();
    });

    const run = async (fn) => { setBusy(true); setMsg(''); try { await fn(); } catch (e) { setMsg(e.message); } setBusy(false); };

    // ---- adding
    const pick = (files) => run(async () => {
        for (const file of files) {
            setMsg(`Reading ${file.name}…`);
            const buffer = await decodeFile(file), name = file.name.replace(/\.[^.]+$/, '');
            setQueue(p => [...p, { id: newId(name), file, buffer, name, tags: '', edit: fresh(buffer), trim: false }]);
        }
        setMsg('');
    });
    const patch = (id, p) => setQueue(l => l.map(s => (s.id === id ? { ...s, ...p } : s)));
    const drop = (id) => setQueue(l => l.filter(s => s.id !== id));
    const upload = () => run(async () => {
        if (!license.trim()) throw new Error('Enter the licence first.');
        const add = [];
        const parts = queue.flatMap(x => (x.sections?.length ? x.sections.map(s => ({ ...x, id: newId(s.name), name: s.name, edit: s.edit })) : [x]));
        for (const [i, x] of parts.entries()) {
            setMsg(`Uploading ${i + 1} of ${parts.length}…`);
            const { blob, duration } = await render(x.file, x.buffer, x.edit);
            await putFile(x.id, blob);
            add.push({ id: x.id, name: x.name.trim() || 'Song', mood, license, tags: tagsOf(x.tags), duration, size: blob.size, v: Date.now() });
        }
        const list=await saveList({add});
        if(!Array.isArray(list))throw Error('Check the music list before retrying.');
        setSongs(list);setQueue([]);
        if(!inline)await loadPending();
        onAdded?.(list,add);
        setMsg(canManage ? `Added ${add.length} song${add.length > 1 ? 's' : ''}.` : 'Sent to admin for approval.');
    });

    // ---- editing saved songs
    const edit = (song) => run(async () => {
        setMsg(`Opening ${song.name}…`);
        const token=sessionStorage.getItem(KEY);
        const r = await fetch(fileUrl(song), { cache: 'no-store' });
        if(sessionStorage.getItem(KEY)!==token)throw Error('Session changed.');
    if (!r.ok) throw new Error('Could not download that song.');
        const blob = await r.blob(), buffer = await decodeFile(blob);
        setOpen({ ...song, tags: song.tags.join(', '), blob, buffer, edit: fresh(buffer) });
        setMsg('');
    });
    const save = (asCopy) => run(async () => {
        const { blob: old, buffer, edit: e, sections, ...song } = open, cut = changed(e, buffer);
        if (cut && !asCopy && !confirm('Replace the old audio with this cut? The old version is deleted and cannot be restored.')) return;
        const id = asCopy ? newId(song.name) : song.id, next = { ...song, id, tags: tagsOf(song.tags) };
        if (cut || asCopy) {
            setMsg('Saving audio…');
            const out = cut ? await render(old, buffer, e) : { blob: old, duration: song.duration };
            await putFile(id, out.blob); // same id = the old file is overwritten, so templates keep working
            Object.assign(next, { duration: out.duration, size: out.blob.size, v: Date.now() });
        }
        setSongs(await saveList({ add: [next] })); setOpen(null); setMsg(asCopy ? 'Saved as a new song.' : 'Saved.');
    });
    const saveSections = () => run(async () => {
        const { blob: old, buffer, edit: _, sections, ...song } = open, add = [];
        for (const [i, s] of sections.entries()) {
            setMsg(`Saving section ${i + 1} of ${sections.length}…`);
            const id = newId(s.name), out = await render(old, buffer, s.edit);
            await putFile(id, out.blob);
            add.push({ ...song, id, name: s.name.trim() || song.name, tags: tagsOf(song.tags), duration: out.duration, size: out.blob.size, v: Date.now() });
        }
        setSongs(await saveList({ add })); setOpen(null); setMsg(`Added ${add.length} song${add.length > 1 ? 's' : ''}.`);
    });
    const remove = (s) => confirm(`Delete “${s.name}”? Templates using it will lose their sound.`) && run(async () => { setSongs(await saveList({ remove: [s.id] })); setOpen(null); });

    const moods = [...new Set(songs.map(s => s.mood).filter(Boolean))].sort();
    const tagList = [...new Set([...MUSIC_TAGS, ...ALL_TAGS, ...songs.flatMap(s => s.tags)])];
    const needle = q.trim().toLowerCase();
    const shown = songs.filter(s => (!filter || s.mood === filter) && (!needle || `${s.name} ${s.mood} ${s.tags.join(' ')}`.toLowerCase().includes(needle)));
    const used = songs.reduce((n, s) => n + s.size, 0);

    return (<div className="mu">
        {!inline&&<><div className="mu-head"><h3>Music</h3><small>{songs.length} songs · {(used / 1e6).toFixed(1)} MB of audio</small></div>
        </>}

        <label className={'mu-drop' + (over ? ' on' : '')} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
            onDrop={e => { e.preventDefault(); setOver(false); if (!busy) pick([...e.dataTransfer.files]); }}>
            <b>＋ Add songs</b><small>Drop files here or tap to choose (MP3, WAV, M4A, FLAC, OGG)</small>
            <input type="file" hidden multiple disabled={busy} accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg" onChange={e => { pick([...e.target.files]); e.target.value = ''; }}/>
        </label>

        {queue.length > 0 && <>
            <div className="mu-row">
                <input className="in" placeholder="Mood for these (love, birthday…)" value={mood} onChange={e => setMood(e.target.value)}/>
                <Licence value={license} change={setLicense}/><small>Select only music you have rights to publish. Keep proof of permission.</small>
            </div>
            {queue.map(x => (<div className="mu-card" key={x.id}>
                <div className="mu-row">
                    <input className="in" aria-label="Name" value={x.name} onChange={e => patch(x.id, { name: e.target.value })}/>
                    <TagInput value={x.tags} suggestions={tagList} onChange={tags => patch(x.id, { tags })}/>
                    <button className="btn ghost sm" onClick={() => patch(x.id, { trim: !x.trim })}>✂ {x.trim ? 'Close' : 'Cut'}</button>
                    <button className="btn ghost sm" disabled={busy} onClick={() => drop(x.id)}>Remove</button>
                </div>
                <small>{x.sections?.length ? `${x.sections.length} section${x.sections.length > 1 ? 's' : ''} will be uploaded as separate songs` : `${(x.edit.end - x.edit.start).toFixed(1)}s of ${x.buffer.duration.toFixed(1)}s`}</small>
                {x.trim && <>
                    <Trimmer buffer={x.buffer} edit={x.edit} onChange={e => patch(x.id, { edit: e })}/>
                    <Sections name={x.name} duration={x.buffer.duration} edit={x.edit} list={x.sections} onChange={(sections, edit) => patch(x.id, { sections, edit })}/>
                </>}
            </div>))}
            <button className="btn" disabled={busy} onClick={upload}>Upload {queue.reduce((n, x) => n + (x.sections?.length || 1), 0)}</button>
        </>}
        {msg && <p role="status" style={{ margin: 0 }}>{msg}</p>}

        {!inline&&<>{pending.length > 0 && <>
            <h4>Waiting for approval ({pending.length})</h4>
            {pending.map(s => <div className="mu-card" key={s.id}>
                <b>{s.name}</b><small>{canManage ? `from ${s.by} · ` : 'not live yet · '}{s.tags.join(', ')} · {s.license}</small>
                <audio controls preload="none" src={fileUrl(s)}/>
                {canManage && <div className="mu-row">
                    <button className="btn sm" disabled={busy} onClick={() => decide(s, 'approve')}>Make live</button>
                    <button className="btn ghost sm" disabled={busy} onClick={() => decide(s, 'reject')}>Reject</button>
                </div>}
            </div>)}
        </>}

        <input className="in" placeholder="Search name, mood or tag" value={q} onChange={e => { setQ(e.target.value); setLimit(30); }}/>
        {moods.length > 0 && <div className="mu-chips">{['', ...moods].map(m => <button key={m} className={'mu-chip' + (filter === m ? ' on' : '')} onClick={() => { setFilter(m); setLimit(30); }}>{m || 'All'}</button>)}</div>}

        {shown.slice(0, limit).map(s => (<div className="mu-card" key={s.id}>
            <div className="mu-song">
                <div><b>{s.name}</b><small>{s.mood || 'no mood'} · {s.duration.toFixed(1)}s · {Math.round(s.size / 1000)} KB</small></div>
                {canManage && <>
                    <button className="btn ghost sm" disabled={busy} onClick={() => (open?.id === s.id ? setOpen(null) : edit(s))}>{open?.id === s.id ? 'Close' : '✎ Edit'}</button>
                    <button className="btn ghost sm" disabled={busy} onClick={() => remove(s)}>Delete</button>
                </>}
            </div>
            <audio controls preload="none" aria-label={'Listen to '+s.name} src={fileUrl(s)}/>
            <small>{s.license||'Licence unspecified'}</small>
            <TrackLinks song={s} items={items} user={user} refresh={refresh}/>
            {open?.id === s.id && <>
                <Licence value={open.license} change={license=>setOpen(o=>({...o,license}))}/>
                <div className="mu-row">
                    <input className="in" aria-label="Name" value={open.name} onChange={e => setOpen({ ...open, name: e.target.value })}/>
                    <input className="in" aria-label="Mood" placeholder="Mood" value={open.mood} onChange={e => setOpen({ ...open, mood: e.target.value })}/>
                    <TagInput value={open.tags} suggestions={tagList} onChange={tags => setOpen(o => ({ ...o, tags }))}/>
                </div>
                <Trimmer buffer={open.buffer} edit={open.edit} onChange={e => setOpen(o => ({ ...o, edit: e }))}/>
                <Sections name={open.name} duration={open.buffer.duration} edit={open.edit} list={open.sections} onChange={(sections, edit) => setOpen(o => ({ ...o, sections, edit }))}/>
                {open.sections?.length > 0 && <button className="btn sm" disabled={busy} onClick={saveSections}>Save {open.sections.length} section{open.sections.length > 1 ? 's' : ''} as new songs</button>}
                <div className="mu-row">
                    <button className="btn sm" disabled={busy || !open.name.trim()} onClick={() => save(false)}>Save</button>
                    <button className="btn ghost sm" disabled={busy || !open.name.trim()} onClick={() => save(true)}>Save as new song</button>
                </div>
            </>}
        </div>))}
        {shown.length > limit && <button className="btn ghost sm" onClick={() => setLimit(limit + 30)}>Show more</button>}</>}
    </div>);
}
