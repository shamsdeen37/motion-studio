import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ChevronLeft, Diamond, Download, FolderOpen, Image as ImageIcon, Layers, Music, PanelLeft, PanelRight, Pause, Play, Plus, Redo2, RotateCcw, Save, SkipBack, SlidersHorizontal, Sparkles, Type as TypeIcon, Undo2, Upload, Volume2, VolumeX, X } from 'lucide-react';
import { useTemplateBody } from '../hooks/useCatalog';
import { getTemplateBody, resetCatalog } from '../templates/catalog';
import { DKEY, call, hasToken } from './adminApi';
import { exportMp4 } from '../video/export/exporter';
import { useSlots } from '../hooks/useSlots';
import { AdSlot } from '../components/Layout';
import { useProject } from '../editor/useProject';
import { KINDS, SCENE_TRACKS } from '../editor/schema';
import { addLayer, canSplit, duplicateLayer, getLayer, pasteLayer, removeLayer, splitLayer, validateTemplate } from '../editor/ops';
import { loadUserPresets, makeUserPreset, saveUserPresets } from '../editor/presets';
import { deleteKey, keyAt, keyAtTime, neighborKey, toggleKeyAt, tracksOf } from '../editor/keyframes';
import { moveLayer } from '../editor/gestures';
import AudioPanel from '../editor/AudioPanel';
import { AudioPreview, clipLen, decodeFile, mixdown, peaks as makePeaks } from '../audio/audio';
import { deleteAudio, loadAudio, saveAudio } from '../audio/store';
import Timeline, { fmtTime } from '../editor/Timeline';
import Stage from '../editor/Stage';
import Inspector from '../editor/Inspector';
import { LayerList, PresetPanel, QuickBar } from '../editor/Library';
import '../editor/editor.css';

const LAYOUT_KEY = 'motionstudio:layout';
const DEFAULT_LAYOUT = { lw: 290, rw: 330, th: 290, left: true, right: true, zoom: 1, autoKey: true };
const loadLayout = () => { try { return { ...DEFAULT_LAYOUT, ...JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') }; } catch { return DEFAULT_LAYOUT; } };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function useMobile() {
    const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 900px)').matches);
    useEffect(() => {
        const q = window.matchMedia('(max-width: 900px)'), f = () => setM(q.matches);
        q.addEventListener('change', f);
        return () => q.removeEventListener('change', f);
    }, []);
    return m;
}

/** Drag bar between panels. dir = +1 grows the value when dragging right/down, -1 when dragging left/up. */
function Splitter({ axis, dir, value, min, max, onChange, className, style, onReset }) {
    const down = (e) => {
        e.preventDefault();
        const p0 = axis === 'x' ? e.clientX : e.clientY, v0 = value;
        const move = (ev) => onChange(clamp(v0 + dir * ((axis === 'x' ? ev.clientX : ev.clientY) - p0), min, max));
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    };
    return <div className={`ed-split ${axis} ${className ?? ''}`} style={style} onPointerDown={down} onDoubleClick={onReset} title="Drag to resize · double-click to reset" />;
}

export default function Editor() {
    const { id } = useParams();
    const [sp] = useSearchParams();
    // ?admin=1 only switches the UI on; the server still checks the login token on every save.
    return sp.get('admin') === '1' && hasToken() ? <AdminEditor id={id ?? ''} draftKey={sp.get('draft')}/> : <PublicEditor id={id ?? ''}/>;
}

function PublicEditor({ id }) {
    const { tpl: base, status } = useTemplateBody(id);
    if (status === 'loading')
        return <div className="prose"><p>Loading template…</p></div>;
    if (!base)
        return <div className="prose"><h1>{status === 'error' ? 'Could not load template' : 'Template not found'}</h1><Link to="/explore" className="btn">Back to templates</Link></div>;
    return <EditorInner key={base.id} base={base}/>;
}

/** Admin: loads the freshest copy straight from the admin API (never from a cache) and enables "Save to database". */
function AdminEditor({ id, draftKey }) {
    const isDraft = id.startsWith('draft-');
    const [s, set] = useState({ status: 'loading', tpl: null, error: '', state: 'approved' });
    useEffect(() => {
        let on = true, state = 'approved';
        set({ status: 'loading', tpl: null, error: '', state });
        (isDraft ? getTemplateBody(id) : call(`/admin/templates/${id}`).then(r => { state = r.status ?? 'approved'; return r.body; }))
            .then(tpl => { const bad = validateTemplate(tpl); if (on) set(bad ? { status: 'error', tpl: null, error: bad, state } : { status: 'ready', tpl, error: '', state }); })
            .catch(e => on && set({ status: e.status === 404 ? 'missing' : e.status === 401 ? 'auth' : 'error', tpl: null, error: e.message }));
        return () => { on = false; };
    }, [id, isDraft]);
    if (s.status === 'loading') return <div className="prose"><p>Loading template…</p></div>;
    if (!s.tpl) return <div className="prose"><h1>{s.status === 'auth' ? 'Admin session expired' : s.status === 'missing' ? 'Template not found' : 'Could not load template'}</h1><p>{s.status === 'auth' ? 'Log in again on the admin page, then reopen this template.' : s.error}</p><Link to="/admin" className="btn">Back to admin</Link></div>;
    return <EditorInner key={s.tpl.id} base={s.tpl} admin={{ mode: !isDraft ? 'live' : draftKey ? 'draft' : 'preview', id, draftKey, state: s.state }}/>;
}

function EditorInner({ base, admin = null }) {
    const { project: tpl, commit, begin, end, undo, redo, reset, replaceAll, canUndo, canRedo, edited } = useProject(base, { persist: !admin });
    const { slots, load, loadMany, remove } = useSlots(base.requiredImages + (base.cutouts ?? 0), base.requiredImages, { demo: true }); // empty slots start with built-in demo images (preview only)
    const mobile = useMobile();
    const [layout, setLayout] = useState(loadLayout), [sheet, setSheet] = useState(null);
    const [tab, setTab] = useState('media');
    const [sel, setSelRaw] = useState(null), [trackKey, setTrackKey] = useState('scale');
    const [time, setTime] = useState(0), [playing, setPlaying] = useState(false), [pps, setPps] = useState(80), [over, setOver] = useState(-1);
    const [prog, setProg] = useState(null), [url, setUrl] = useState(null), [err, setErr] = useState(null), [msg, setMsg] = useState(null);
    const [userPresets, setUserPresetsState] = useState(loadUserPresets);
    const [fontTick, setFontTick] = useState(0);
    const abort = useRef(null), pick = useRef(null), target = useRef(0), openRef = useRef(null), clipboard = useRef(null);
    const cutPick = useRef(null), cutTarget = useRef(0);
    const [busy, setBusy] = useState(-1);
    const L = (patch) => setLayout(l => ({ ...l, ...patch }));
    useEffect(() => { try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout)); } catch { /* ignore */ } }, [layout]);

    // ---- music
    const [audioBuf, setAudioBuf] = useState(null), [muted, setMuted] = useState(false);
    const pv = useRef(new AudioPreview()), timeRef = useRef(0), mobileRef = useRef(mobile);
    mobileRef.current = mobile;
    const peaksArr = useMemo(() => (audioBuf ? makePeaks(audioBuf) : null), [audioBuf]);
    const [selKey, setSelKey] = useState(null); // the selected keyframe: { kind, i, track, idx }

    const setUserPresets = (l) => { setUserPresetsState(l); saveUserPresets(l); };
    const setSel = useCallback((s) => {
        setSelRaw(s); setSelKey(null);
        if (s?.kind === 'audio') { setTab('audio'); setLayout(l => (l.left ? l : { ...l, left: true })); if (mobileRef.current) setSheet('left'); return; }
        const tracks = s && s.kind !== 'scene' ? KINDS[s.kind]?.tracks : SCENE_TRACKS;
        if (tracks?.length) setTrackKey(k => (tracks.some(t => t.k === k) ? k : tracks[0].k));
    }, []);
    // undo / delete can leave the selection pointing at nothing
    const selOk = useMemo(() => (!sel ? null : sel.kind === 'audio' ? (tpl.audio ? sel : null) : sel.kind === 'scene' ? sel : tpl[KINDS[sel.kind].list]?.[sel.i] ? sel : null), [sel, tpl]);
    const selKeyOk = selKey && selOk && selOk.kind === selKey.kind && selOk.i === selKey.i && keyAt(tpl, selKey) ? selKey : null;

    useEffect(() => { // reopen a saved project: fetch its music back from this device
        if (tpl.audio && !audioBuf) loadAudio(base.id).then(b => b && decodeFile(b)).then(buf => buf && setAudioBuf(buf)).catch(() => { });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    async function importAudio(file) {
        try {
            const buf = await decodeFile(file);
            setAudioBuf(buf); saveAudio(base.id, file);
            commit(d => { d.audio = { name: file.name, start: 0, trimStart: 0, trimEnd: +buf.duration.toFixed(2), fileDuration: +buf.duration.toFixed(2), volume: 1, fadeIn: 0, fadeOut: 0 }; });
            setMsg(`Added “${file.name}” (${buf.duration.toFixed(1)}s). Use “Detect beats” in the Audio tab to sync effects to it.`);
        } catch (e) { setMsg(e.message); }
    }
    function removeAudio() { commit(d => { delete d.audio; }); setAudioBuf(null); deleteAudio(base.id); setSelRaw(r => (r?.kind === 'audio' ? null : r)); }

    // custom canvas fonts must be loaded before drawing / exporting
    useEffect(() => { Promise.all((tpl.fonts ?? []).map(f => document.fonts.load(f))).then(() => setFontTick(n => n + 1)).catch(() => { }); }, [tpl.fonts]);
    useEffect(() => { // fonts picked in the inspector
        const used = [...new Set((tpl.textLayers ?? []).map(l => l.font).filter(Boolean))];
        Promise.all(used.map(f => document.fonts.load(`400 100px ${f}`))).then(() => setFontTick(n => n + 1)).catch(() => { });
    }, [tpl.textLayers]);

    const sources = useMemo(() => slots.map(s => s?.bitmap), [slots]);
    const exportSources = useMemo(() => slots.map(s => (s && !s.demo ? s.bitmap : undefined)), [slots]); // demo images are never rendered into an export
    const thumbs = useMemo(() => slots.map(s => s?.url), [slots]);

    timeRef.current = time;
    const audioKey = JSON.stringify(tpl.audio ?? null);
    useEffect(() => { // playback: the clock drives the playhead and keeps the music in sync
        if (!playing) { pv.current.stop(); return; }
        const cfg = tpl.audio, inClip = (t) => cfg && audioBuf && t >= cfg.start && t < cfg.start + clipLen(cfg);
        pv.current.play(audioBuf, cfg, timeRef.current, muted);
        let last = performance.now(), raf = 0;
        const tick = (n) => {
            const dt = (n - last) / 1000; last = n;
            let t = timeRef.current + dt, wrapped = false;
            if (t >= tpl.duration) { t = 0; wrapped = true; }
            timeRef.current = t; setTime(t);
            if (wrapped || (inClip(t) && !muted && (!pv.current.active || Math.abs(pv.current.projectTime() - t) > 0.2))) pv.current.play(audioBuf, cfg, t, muted);
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => { cancelAnimationFrame(raf); pv.current.stop(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playing, tpl.duration, audioBuf, muted, audioKey]);
    useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

    // ---- layer + keyframe actions (toolbar buttons AND keyboard shortcuts share these)
    const live = useRef({});
    live.current = { tpl, sel: selOk, selKey: selKeyOk, time, trackKey, autoKey: layout.autoKey, removeAudio };
    const act = useMemo(() => {
        const cur = () => { const { tpl: p, sel: s } = live.current; return s && s.kind !== 'scene' && s.kind !== 'audio' ? { s, layer: p[KINDS[s.kind].list][s.i] } : null; };
        const stepFrame = () => 1 / live.current.tpl.fps;
        const a = {
            split() {
                const c = cur(), t = +live.current.time.toFixed(3);
                if (!c || c.s.kind === 'effect' || !canSplit(c.layer, t)) return;
                let ni = -1; commit(d => { ni = splitLayer(d, c.s.kind, c.s.i, t); });
                setSel({ kind: c.s.kind, i: ni });
            },
            dup() { const c = cur(); if (!c) return; let ni = -1; commit(d => { ni = duplicateLayer(d, c.s.kind, c.s.i); }); setSel({ kind: c.s.kind, i: ni }); },
            del() { if (live.current.sel?.kind === 'audio') { live.current.removeAudio(); return; } const c = cur(); if (!c) return; commit(d => removeLayer(d, c.s.kind, c.s.i)); setSelRaw(null); setSelKey(null); },
            hide() { const c = cur(); if (!c) return; commit(d => { const l = d[KINDS[c.s.kind].list][c.s.i]; if (l.hidden) delete l.hidden; else l.hidden = true; }); },
            copy() { const c = cur(); if (!c) return false; clipboard.current = { kind: c.s.kind, layer: JSON.parse(JSON.stringify(c.layer)) }; return true; },
            paste() {
                const cb = clipboard.current; if (!cb) return false;
                let ni = -1; commit(d => { ni = pasteLayer(d, cb.kind, cb.layer, +live.current.time.toFixed(3)); });
                setSel({ kind: cb.kind, i: ni }); return true;
            },
            // arrow keys: move the selected element by 1px (Shift = 10px). Honours auto-key like dragging does.
            nudge(dx, dy) {
                const c = cur(), { tpl: p, time: t, autoKey } = live.current;
                if (!c || !['text', 'image', 'sticker', 'line', 'shape'].includes(c.s.kind)) return false;
                const snap = JSON.parse(JSON.stringify(c.layer)), lt = clamp(t - c.layer.start, 0, c.layer.end - c.layer.start);
                commit(d => moveLayer(d[KINDS[c.s.kind].list][c.s.i], c.s.kind, snap, dx, dy, p.width, p.height, { lt, autoKey }), `nudge-${c.s.kind}-${c.s.i}`);
                return true;
            },
            // ---- keyframes
            keyDelAt(k) { commit(d => deleteKey(d, k)); setSelKey(null); },
            keyDel() { const k = live.current.selKey; if (k) a.keyDelAt(k); },
            keyToggle() {
                const { sel: s, time: t, trackKey: tk } = live.current;
                if (!s || s.kind === 'audio' || s.kind === 'effect' || !tracksOf(s.kind).some(x => x.k === tk)) return;
                commit(d => { toggleKeyAt(d, s.kind, s.i, tk, t); });
            },
            keyJump(dir) {
                const { tpl: p, sel: s, time: t } = live.current;
                if (!s || s.kind === 'audio' || s.kind === 'effect') return;
                const layer = s.kind === 'scene' ? p.scene : p[KINDS[s.kind].list][s.i], k = neighborKey(layer, s.kind, t, dir);
                if (!k) return;
                setPlaying(false); setTime(clamp(k.t, 0, p.duration - 1 / p.fps)); setTrackKey(k.track); setSelKey({ kind: s.kind, i: s.i, track: k.track, idx: k.idx });
            },
            frame(dir, big) { setPlaying(false); setTime(t => clamp(t + dir * (big ? 1 : stepFrame()), 0, live.current.tpl.duration - stepFrame())); },
        };
        return a;
    }, [commit, setSel]);

    // keyboard: Space play/pause · Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo/redo · S split · Del delete (a selected keyframe first) · Ctrl+D duplicate
    //           Ctrl+C / Ctrl+V copy/paste layer · arrows nudge the selected element (Shift = 10px), or step a frame when nothing is selected
    //           Alt+← / Alt+→ or , / . always step a frame · K add/remove keyframe · Q / E previous / next keyframe · B tap a beat · Home / End · Esc deselect
    useEffect(() => {
        const onKey = (e) => {
            const el = e.target, tag = el.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return;
            const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase(), { tpl: p, sel: s, selKey: sk } = live.current;
            const seek = (fn) => { e.preventDefault(); setPlaying(false); setTime(t => clamp(fn(t), 0, p.duration - 1 / p.fps)); };
            if (e.code === 'Space') { e.preventDefault(); setPlaying(v => !v); }
            else if (mod && key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
            else if (mod && key === 'y') { e.preventDefault(); redo(); }
            else if (mod && key === 'd') { e.preventDefault(); act.dup(); }
            else if (mod && key === 'c') { if (act.copy()) e.preventDefault(); }
            else if (mod && key === 'v') { if (act.paste()) e.preventDefault(); }
            else if (!mod && !e.altKey && key === 's') { e.preventDefault(); act.split(); }
            else if (!mod && key === 'k') { e.preventDefault(); act.keyToggle(); }
            else if (!mod && key === 'q') { e.preventDefault(); act.keyJump(-1); }
            else if (!mod && key === 'e') { e.preventDefault(); act.keyJump(1); }
            else if (!mod && key === 'b' && p.audio) commit(d => { d.beats = [...new Set([...(d.beats ?? []), +timeRef.current.toFixed(2)])].sort((x, y) => x - y); }); // tap beats while playing
            else if (e.key === 'Delete' || e.key === 'Backspace') { if (sk) { e.preventDefault(); act.keyDel(); } else if (s && s.kind !== 'scene') { e.preventDefault(); act.del(); } }
            else if (e.key === 'Escape') { if (sk) setSelKey(null); else setSelRaw(null); }
            else if (key === ',') act.frame(-1, e.shiftKey);
            else if (key === '.') act.frame(1, e.shiftKey);
            else if (e.key.startsWith('Arrow')) {
                e.preventDefault();
                const n = e.shiftKey ? 10 : 1, v = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key];
                if (e.altKey || !act.nudge(v[0], v[1])) { if (v[0]) act.frame(Math.sign(v[0]), e.shiftKey); }
            }
            else if (e.key === 'Home') seek(() => 0);
            else if (e.key === 'End') seek(() => p.duration);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [undo, redo, act, commit]);

    // ---- quick text editing (linked `key` groups share their text)
    const shown = useMemo(() => tpl.textLayers.map((l, i) => l.editable !== false && (!l.key || tpl.textLayers.findIndex(x => x.key === l.key && x.editable !== false) === i)), [tpl.textLayers]);
    const setText = (i, patch) => commit(d => {
        const src = d.textLayers[i];
        if (!src) return;
        d.textLayers.forEach((l, k) => {
            if (k !== i && !(patch.text != null && src.key && l.key === src.key)) return;
            if (patch.text != null) l.text = patch.text;
            if (patch.size != null) l.size = patch.size;
            if (patch.color != null) { l.color = patch.color; l.fill = patch.color; }
        });
    }, `q-text-${i}`);
    const colorOf = (l) => { const f = l.fill ?? l.color; const v = Array.isArray(f) ? f[0] : f; return /^#[0-9a-f]{6}$/i.test(v ?? '') ? v : '#ffffff'; };
    const addText = () => { let ni = -1; commit(d => { ni = addLayer(d, 'text', +time.toFixed(2)); }); setSel({ kind: 'text', i: ni }); if (mobile) setSheet('right'); };

    // ---- photos / cutouts
    const filled = slots.slice(0, base.requiredImages).filter(s => s && !s.demo).length, ready = filled === base.requiredImages;
    const cutBase = base.requiredImages, cutCount = base.cutouts ?? 0;
    async function autoRemove(k) {
        const src = slots[k]; if (!src || src.demo) return;
        setBusy(k); setErr(null);
        try {
            const { removeBackground } = await import('@imgly/background-removal');
            await load(cutBase + k, await removeBackground(src.file, { model: 'isnet' }));
        } catch (e) { setErr('Background removal failed: ' + e.message); }
        setBusy(-1);
    }
    async function autoRemoveAll() { for (let k = 0; k < Math.min(cutCount, cutBase); k++) if (slots[k] && !slots[k].demo) await autoRemove(k); }
    const drop = (i) => (e) => { e.preventDefault(); setOver(-1); loadMany([...e.dataTransfer.files], i); };

    // ---- export / project files
    async function doExport() {
        setErr(null); setUrl(null); setPlaying(false); abort.current = new AbortController();
        try {
            const mix = tpl.audio && audioBuf ? await mixdown(audioBuf, tpl.audio, tpl.duration) : null;
            if (tpl.audio && !audioBuf) setMsg('Exporting without music: the audio file isn’t loaded. Re-add it in the Audio tab.');
            setUrl(URL.createObjectURL(await exportMp4(tpl, exportSources, setProg, abort.current.signal, mix, setMsg)));
        }
        catch (e) { setErr(e.name === 'AbortError' ? 'Export cancelled.' : e.message); }
        setProg(null);
    }
    // ---- admin only: write the edited template back (live -> database, draft -> the admin's review list)
    const [saving, setSaving] = useState(false), [savedSig, setSavedSig] = useState(() => JSON.stringify(base));
    const dirty = !!admin && JSON.stringify(tpl) !== savedSig;
    useEffect(() => { // don't lose unsaved admin edits to an accidental tab close
        if (!dirty) return;
        const f = (e) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', f);
        return () => window.removeEventListener('beforeunload', f);
    }, [dirty]);
    async function adminSave() {
        setSaving(true); setErr(null);
        try {
            const musicNote = tpl.audio ? ' Note: music files are not stored on the server, so visitors will not hear this music.' : '';
            if (admin.mode === 'live') {
                const r = await call(`/admin/templates/${admin.id}`, { method: 'PUT', body: { body: tpl } });
                resetCatalog(); // this browser forgets its cached copy; visitors pick it up within a few minutes
                const where = admin.state === 'review' ? 'Saved. It is still in review — approve it on the Admin page to publish.' : 'Saved — the live JSON is updated. Visitors see it within a few minutes.';
                setMsg((r.warnings?.length ? `${where} Warnings: ${r.warnings.join(' ')}` : where) + musicNote);
            } else {
                const list = JSON.parse(sessionStorage.getItem(DKEY) ?? '[]'), d = list.find(x => x.key === admin.draftKey);
                if (!d) throw new Error('This template is no longer in the admin review list.');
                let origId = tpl.id; try { origId = JSON.parse(d.text).id ?? origId; } catch { /* keep */ }
                d.text = JSON.stringify({ ...tpl, id: origId }, null, 2);
                sessionStorage.setItem(DKEY, JSON.stringify(list));
                setMsg('Saved to the review list. Go back to Admin and click Upload to publish it.' + musicNote);
            }
            setSavedSig(JSON.stringify(tpl));
        } catch (e) { setMsg(e.status === 401 ? 'Admin session expired. Log in again on the admin page (your edits here are still open).' : `Could not save: ${e.message}`); }
        setSaving(false);
    }
    function saveProject() {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(tpl, null, 1)], { type: 'application/json' }));
        a.download = `${tpl.id}.json`; a.click(); URL.revokeObjectURL(a.href);
        setMsg('Saved. Drop this file into src/templates/configurations/ to make it a permanent template.');
    }
    async function openProject(file) {
        try {
            const o = JSON.parse(await file.text()), bad = validateTemplate(o);
            if (bad) throw new Error(bad);
            replaceAll(o); setSelRaw(null); setMsg('Project loaded.');
        } catch (e) { setMsg('Could not open file: ' + e.message); }
    }
    const savePreset = (kind, layer) => {
        const name = window.prompt('Preset name?', `My ${KINDS[kind].label.toLowerCase()}`);
        if (name) { setUserPresets([...userPresets, makeUserPreset(name, kind, layer)]); setMsg(`Saved preset “${name}”.`); setTab('presets'); }
    };

    const isLayer = !!selOk && selOk.kind !== 'scene' && selOk.kind !== 'audio';
    const selLayer = isLayer ? getLayer(tpl, selOk) : null;
    const keyHolder = selOk && selOk.kind !== 'audio' && selOk.kind !== 'effect' ? (selOk.kind === 'scene' ? tpl.scene : selLayer) : null;
    const trackDef = selOk && selOk.kind !== 'audio' ? tracksOf(selOk.kind).find(t => t.k === trackKey) : null;
    const tools = {
        undo, redo, canUndo, canRedo, split: act.split, dup: act.dup, del: act.del, hide: act.hide, hasLayer: !!selLayer, hidden: !!selLayer?.hidden,
        canSplit: !!selLayer && selOk.kind !== 'effect' && canSplit(selLayer, time),
        key: {
            enabled: !!trackDef && (selOk.kind === 'scene' || !!selLayer), trackLabel: trackDef?.l ?? '', toggle: act.keyToggle, jump: act.keyJump, del: act.keyDel, delAt: act.keyDelAt,
            here: !!trackDef && !!keyHolder && keyAtTime(keyHolder, selOk.kind, trackKey, time) >= 0, canDelete: !!selKeyOk,
        },
    };
    const tabs = [['media', 'Media'], ['text', 'Text'], ['layers', 'Layers'], ['presets', 'Presets'], ['audio', 'Audio'], ['export', 'Export']];
    const openTab = (id) => { setTab(id); if (mobile) setSheet('left'); else L({ left: true }); };
    const dock = [['media', 'Media', ImageIcon], ['text', 'Text', TypeIcon], ['layers', 'Layers', Layers], ['presets', 'Effects', Sparkles], ['audio', 'Audio', Music], ['edit', 'Edit', SlidersHorizontal], ['export', 'Export', Download]];

    return (<>
    <input ref={pick} type="file" hidden multiple accept="image/jpeg,image/png,image/webp" onChange={e => { loadMany([...(e.target.files ?? [])], target.current); e.target.value = ''; }}/>
    <input ref={cutPick} type="file" hidden accept="image/png,image/webp" onChange={e => { if (e.target.files[0]) load(cutBase + cutTarget.current, e.target.files[0]); e.target.value = ''; }}/>
    <input ref={openRef} type="file" hidden accept="application/json,.json" onChange={e => { if (e.target.files[0]) openProject(e.target.files[0]); e.target.value = ''; }}/>
    <div className="ed" style={{ '--lw': (layout.left ? layout.lw : 0) + 'px', '--rw': (layout.right ? layout.rw : 0) + 'px', '--th': layout.th + 'px' }}>
      <aside className={'ed-left' + (layout.left ? '' : ' off') + (sheet === 'left' ? ' sheet' : '')}>
        <button className="ed-sheet-x" onClick={() => setSheet(null)}><X size={16}/> Close</button>
        <div className="ed-tabs">{tabs.map(([id, n]) => <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{n}</button>)}</div>

        {tab === 'media' && <>
          <h4>Photos · {filled}/{base.requiredImages}</h4>
          <div className="ed-slots">{slots.slice(0, base.requiredImages).map((s, i) => (<div key={i} className={'slot' + (over === i ? ' over' : '')} onClick={() => { target.current = i; pick.current?.click(); }} onDragOver={e => { e.preventDefault(); setOver(i); }} onDragLeave={() => setOver(-1)} onDrop={drop(i)}>
              {s ? <><img src={s.url} alt={`Slot ${i + 1}`}/>{s.demo ? <em className="demotag">DEMO</em> : <i onClick={e => { e.stopPropagation(); remove(i); }}><X size={12}/></i>}</> : <Plus size={16}/>}
            </div>))}</div>
          <p className="ed-hint">Demo photos show how the template looks. Click a slot to replace one with yours, or drop several photos on the grid to fill in order.</p>
          {cutCount > 0 && <>
            <h4>Cutouts (optional)</h4>
            <div className="ed-slots">{Array.from({ length: cutCount }, (_, k) => { const c = slots[cutBase + k]; return (
              <div key={k} className="slot" title={`Cutout ${k + 1}`} onClick={() => { cutTarget.current = k; cutPick.current?.click(); }}>
                {c ? <><img src={c.url} alt="" style={{ objectFit: 'contain', background: '#555' }}/>{c.demo ? <em className="demotag">DEMO</em> : <i onClick={e => { e.stopPropagation(); remove(cutBase + k); }}><X size={12}/></i>}</> : <span>{busy === k ? '…' : (base.cutoutLabels?.[k] ?? `P${k + 1}`)}</span>}
              </div>); })}</div>
            <p className="ed-hint">Transparent PNGs of the people from photos 1–{Math.min(cutCount, cutBase)}. Best quality: upload your own PNG. Or auto-remove in your browser (downloads a model on first use, slow).</p>
            <button className="btn ghost sm" disabled={busy >= 0 || !slots[0] || slots[0].demo} onClick={autoRemoveAll}>{busy >= 0 ? 'Removing…' : 'Auto-remove all'}</button></>}
          <AdSlot label="Below preview"/>
        </>}

        {tab === 'text' && <>
          <button className="btn sm" style={{ width: '100%', justifyContent: 'center', marginBottom: 12 }} onClick={addText}><Plus size={14}/> Add text at playhead</button>
          <h4>Quick text edit</h4>
          {tpl.textLayers.map((t, i) => !shown[i] ? null : (<div className="ed-field" key={t.id ?? i} style={{ display: 'block' }}>
            <label style={{ display: 'block', marginBottom: 4 }}>Text {i + 1}{t.id ? ` · ${t.id}` : ''}</label>
            <input className="in" style={{ width: '100%' }} value={t.text} maxLength={40} onFocus={() => setSel({ kind: 'text', i })} onChange={e => setText(i, { text: base.keepCase ? e.target.value : e.target.value.toUpperCase() })}/>
            <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
              <input type="color" value={colorOf(t)} onChange={e => setText(i, { color: e.target.value })}/>
              <input type="range" min={20} max={500} value={t.size} style={{ flex: 1, accentColor: '#8B5CF6' }} onChange={e => setText(i, { size: +e.target.value })}/>
            </div></div>))}
          <p className="ed-hint">Tip: double-click any text on the preview to type straight onto it. Select a text layer for fonts, outline, 3D, shadow and animation.</p>
        </>}

        {tab === 'layers' && <LayerList project={tpl} sel={selOk} setSel={setSel} time={time} commit={commit}/>}
        {tab === 'presets' && <PresetPanel project={tpl} sel={selOk} setSel={setSel} time={time} commit={commit} userPresets={userPresets} setUserPresets={setUserPresets}/>}

        {tab === 'audio' && <AudioPanel project={tpl} buffer={audioBuf} commit={commit} time={time} onImport={importAudio} onRemove={removeAudio} setMsg={setMsg}/>}

        {tab === 'export' && <>
          <h4>Export · {tpl.width}×{tpl.height} · {tpl.fps}fps</h4>
          {!prog && <button className="btn" style={{ width: '100%', justifyContent: 'center' }} disabled={!ready} onClick={doExport}><Download size={16}/> Export MP4</button>}
          {!ready && !prog && <p className="ed-hint">Replace all {base.requiredImages} demo photos with yours to export.</p>}
          {prog && <><div className="prog"><div style={{ width: `${(prog.frame / prog.total) * 100}%` }}/></div>
            <p className="ed-hint">{prog.frame}/{prog.total} frames · {Math.round((prog.frame / prog.total) * 100)}%{prog.etaSec != null && ` · ~${Math.ceil(prog.etaSec)}s left`}</p>
            <button className="btn ghost sm" onClick={() => abort.current?.abort()}>Cancel</button></>}
          {err && <p className="err">{err}</p>}
          {url && <><video src={url} controls style={{ width: '100%', borderRadius: 10, marginTop: 12 }}/><a className="btn" style={{ marginTop: 10, width: '100%', justifyContent: 'center' }} href={url} download={`${tpl.id}.mp4`}>Download MP4</a><AdSlot label="Export page"/></>}
        </>}
      </aside>

      <main className="ed-stage">
        <div className="ed-tools">
          <Link to={admin ? '/admin' : '/explore'} className="btn sm ghost" title={admin ? 'Back to admin' : 'Back to templates'}><ChevronLeft size={14}/></Link>
          <button className={'btn sm ghost ed-desk' + (layout.left ? ' lit' : '')} onClick={() => L({ left: !layout.left })} title="Show / hide the media panel"><PanelLeft size={14}/></button>
          <b className="ed-name">{base.name ?? tpl.name}</b>
          <span className="grow"/>
          <button className="btn sm ghost" disabled={!canUndo} onClick={undo} title="Undo (Ctrl+Z)"><Undo2 size={14}/></button>
          <button className="btn sm ghost" disabled={!canRedo} onClick={redo} title="Redo (Ctrl+Shift+Z)"><Redo2 size={14}/></button>
 {tpl.audio && <button className="btn sm ghost" onClick={() => setMuted(m => !m)} title={muted ? 'Unmute preview' : 'Mute preview (the export still includes the music)'}>{muted ? <VolumeX size={14}/> : <Volume2 size={14}/>}</button>}
          <button className={'btn sm ghost' + (layout.autoKey ? ' lit' : '')} onClick={() => L({ autoKey: !layout.autoKey })} title={layout.autoKey ? 'Auto-key ON: moving, scaling or rotating something that already has keyframes sets a keyframe at the playhead. Click to turn off (the whole animation moves instead).' : 'Auto-key OFF: edits shift the whole animation. Click to set keyframes at the playhead instead.'}><Diamond size={14}/> <span className="ed-desk">Auto-key</span></button>
          <select className="in ed-zoomsel ed-desk" value={layout.zoom} onChange={e => L({ zoom: +e.target.value })} title="Preview size">
            {[[1, 'Fit'], [0.75, '75%'], [0.5, '50%'], [0.35, '35%']].map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
          <button className="btn sm ghost ed-desk" onClick={saveProject} title="Save project as JSON"><Save size={14}/></button>
          <button className="btn sm ghost ed-desk" onClick={() => openRef.current?.click()} title="Open project JSON"><FolderOpen size={14}/></button>
          {edited && <button className="btn sm ghost ed-desk" onClick={() => { if (window.confirm('Discard all your edits and restore the original template?')) { reset(); setSelRaw(null); } }}>Reset</button>}
          {admin && admin.mode !== 'preview' && <button className={'btn sm' + (dirty ? '' : ' ghost')} disabled={saving || !dirty} onClick={adminSave} title={admin.mode === 'live' ? (admin.state === 'review' ? 'Save your alignment/layout changes (stays in review)' : 'Update the live template JSON') : 'Write these changes back to the admin review list'}><Upload size={14}/> {saving ? 'Saving…' : dirty ? (admin.mode === 'live' ? (admin.state === 'review' ? 'Save changes' : 'Save & update live') : 'Save to draft') : 'Saved ✓'}</button>}
          {admin?.mode === 'live' && admin.state === 'review' && <button className="btn sm" disabled={saving || dirty} title={dirty ? 'Save your changes first' : 'Publish this template to visitors'} onClick={async () => { try { const { results } = await call('/admin/status', { method: 'POST', body: { ids: [admin.id], status: 'approved' } }); if (!results[0]?.ok) throw new Error(results[0].errors.join(' ')); resetCatalog(); setMsg('Approved — this template is now available to visitors. Reopen it from Admin to keep editing the live copy.'); } catch (e) { setMsg(`Could not approve: ${e.message}`); } }}>Approve &amp; publish</button>}
          <button className="btn sm" onClick={() => openTab('export')}><Download size={14}/> Export</button>
          <button className={'btn sm ghost ed-desk' + (layout.right ? ' lit' : '')} onClick={() => L({ right: !layout.right })} title="Show / hide the inspector"><PanelRight size={14}/></button>
        </div>
        {admin && <p className="ed-hint" style={{ margin: 0, color: '#f59e0b' }}>Admin mode · {admin.mode === 'live' ? (admin.state === 'review' ? `editing “${admin.id}” — IN REVIEW (not visible to visitors yet)` : `editing the LIVE template “${admin.id}”`) : admin.mode === 'draft' ? 'editing an unsaved draft' : 'preview only (nothing can be saved from here)'}. Demo and added photos are for previewing only and are never saved.</p>}
        {msg && <p className="ed-hint" onClick={() => setMsg(null)} style={{ cursor: 'pointer', margin: 0 }}>{msg}</p>}
        <Stage tpl={tpl} sources={sources} time={time} playing={playing} onPause={() => setPlaying(false)} fontTick={fontTick} sel={selOk} setSel={setSel} commit={commit} begin={begin} end={end} zoom={layout.zoom} autoKey={layout.autoKey} onEditText={(i, v) => setText(i, { text: base.keepCase ? v : v.toUpperCase() })}/>
        <QuickBar project={tpl} sel={selOk} commit={commit} onSplit={act.split} onDuplicate={act.dup} onDelete={act.del}/>
        <div className="ed-transport">
          <button className="btn sm ghost" onClick={() => { setTime(0); setPlaying(false); }} title="Back to start (Home)"><SkipBack size={14}/></button>
          <button className="btn sm" onClick={() => setPlaying(p => !p)} title="Play / pause (Space)">{playing ? <Pause size={14}/> : <Play size={14}/>}</button>
          <span className="time">{fmtTime(time)} <small>/ {fmtTime(tpl.duration)}</small></span>
          <input type="range" min={0} max={tpl.duration} step={1 / tpl.fps} value={time} onChange={e => { setPlaying(false); setTime(+e.target.value); }}/>
          <button className="btn sm ghost" onClick={() => { setTime(0); setPlaying(false); }} title="Reset playhead"><RotateCcw size={13}/></button>
        </div>
      </main>

      <Timeline project={tpl} time={time} setTime={setTime} sel={selOk} setSel={setSel} trackKey={trackKey} setTrackKey={setTrackKey} selKey={selKeyOk} setSelKey={setSelKey} commit={commit} begin={begin} end={end} pps={pps} setPps={setPps} thumbs={thumbs} tools={tools} audioBuffer={audioBuf} peaks={peaksArr}/>

      <aside className={'ed-right' + (layout.right ? '' : ' off') + (sheet === 'right' ? ' sheet' : '')}>
        <button className="ed-sheet-x" onClick={() => setSheet(null)}><X size={16}/> Close</button>
        <Inspector project={tpl} sel={selOk} setSel={setSel} time={time} setTime={setTime} commit={commit} trackKey={trackKey} setTrackKey={setTrackKey} selKey={selKeyOk} setSelKey={setSelKey} slotCount={base.requiredImages + (base.cutouts ?? 0)} onSavePreset={savePreset}/>
      </aside>

      {!mobile && layout.left && <Splitter axis="x" dir={1} value={layout.lw} min={200} max={480} onChange={v => L({ lw: v })} onReset={() => L({ lw: DEFAULT_LAYOUT.lw })} className="l" style={{ left: 'calc(var(--lw) - 3px)' }}/>}
      {!mobile && layout.right && <Splitter axis="x" dir={-1} value={layout.rw} min={240} max={560} onChange={v => L({ rw: v })} onReset={() => L({ rw: DEFAULT_LAYOUT.rw })} className="r" style={{ right: 'calc(var(--rw) - 3px)' }}/>}
      <Splitter axis="y" dir={-1} value={layout.th} min={96} max={Math.max(200, (typeof window !== 'undefined' ? window.innerHeight : 800) - 260)} onChange={v => L({ th: v })} onReset={() => L({ th: DEFAULT_LAYOUT.th })} className="b" style={{ bottom: 'calc(var(--th) - 3px)' }}/>

      {mobile && <nav className="ed-dock">{dock.map(([id, n, Icon]) => <button key={id} className={(id === 'edit' ? sheet === 'right' : sheet === 'left' && tab === id) ? 'on' : ''}
        onClick={() => { if (id === 'edit') setSheet(s => (s === 'right' ? null : 'right')); else if (sheet === 'left' && tab === id) setSheet(null); else { setTab(id); setSheet('left'); } }}><Icon size={18}/><span>{n}</span></button>)}</nav>}
    </div></>);
}
