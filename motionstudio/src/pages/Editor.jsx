import MediaWait from '../components/MediaWait';
import {SongDialog} from './SoundPicker';
import {setSong} from './soundtrack';
import {countSite} from '../hooks/audience';
import {clipVolume,detachClip} from '../editor/clipAudio';
import '../fonts.js';
import { classifyMedia, photoAdvice } from '../media/phonePhotos';
import {motion as stickerMotion} from '../stickers/packs';
import {primeSticker} from '../engine/renderer';
import TrackMix from '../editor/TrackMix';
import {MotionTile} from '../editor/MotionThumb';
import '../editor/trial.css';
import { useStagedAudio } from '../editor/AudioPick';
import StickerSheet from '../editor/StickerSheet';
import { stopPreview } from '../audio/preview';
import useBack from '../hooks/useBack';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Sticker, ChevronLeft, ChevronRight, MoreHorizontal, Diamond, Eraser, Download, Image as ImageIcon, Layers, Music, PanelLeft, PanelRight, Pause, Play, Plus, Redo2, SkipForward, Grid3X3, CircleHelp, SkipBack, SlidersHorizontal, Sparkles, Type as TypeIcon, Undo2, Upload, Volume2, VolumeX, X, Check, Scissors, Copy, Trash2, RefreshCw, Shuffle, Crop, Maximize, Gauge, Snowflake, Blend, Ratio, Contrast, Pipette, Captions, AudioWaveform, Clapperboard, PictureInPicture2, ArrowDownToLine, CopyPlus, ClipboardPaste } from 'lucide-react';
import { useTemplateBody } from '../hooks/useCatalog';
import { getTemplateBody, resetCatalog } from '../templates/catalog';
import { draftListKey, call, getUser, hasToken, ownOnly } from './adminApi';
import {report} from '../reports';
import {allowExport} from '../video/export/audioCheck';
import { exportMp4 } from '../video/export/exporter';
import { useSlots } from '../hooks/useSlots';
import { EXTRA_MAX, slotMap } from '../hooks/slotMap';
import { cutoutLayer, neededPhotos, switchCutout } from '../editor/cutouts';
import { removeBg } from '../editor/bgRemoval';
import { AdSlot } from '../components/Layout';
import { useProject } from '../editor/useProject';
import { KINDS, SCENE_TRACKS } from '../editor/schema';
import { ALIGN, alignMany, deleteMany, duplicateMany, has, hideMany, rippleDelete, span, splitMany, trimTo } from '../editor/multi';
import { addLayer, canSplit, duplicateLayer, getLayer, pasteLayer, removeLayer, setClipSpeed, splitLayer, validateTemplate } from '../editor/ops';
import { loadUserPresets, makeUserPreset, saveUserPresets } from '../editor/presets';
import { deleteKey, keyAt, keyAtTime, neighborKey, toggleKeyAt, tracksOf } from '../editor/keyframes';
import { moveLayer } from '../editor/gestures';
import AudioPanel from '../editor/AudioPanel';
import { clipLen, decodeFile, detectFromBuffer, peaks as makePeaks } from '../audio/audio';
import { baseName, bufferToWav, downloadBlob, exportAudioFile, extractAudio, isVideoFile } from '../audio/extract';
import { deleteAudio, loadAudio, saveAudio } from '../audio/store';
import Timeline, { fmtTime } from '../editor/Timeline';
import Stage from '../editor/Stage';
import EditorHelp from '../editor/EditorHelp';
import Inspector from '../editor/Inspector';
import ApplyAllButton from '../editor/ApplyAllButton';
import ClipSheet from '../editor/ClipSheet';
import { loadVideoCutout } from '../video/videoCutout';
import TextSheet from '../editor/TextSheet';
import TransitionSheet from '../editor/TransitionSheet';
import BackgroundSheet from '../editor/BackgroundSheet';
import PhotoSheet from '../editor/PhotoSheet';
import ExportOptions from '../editor/ExportOptions';
import { renderFrame } from '../engine/renderer';
import CaptionPanel from '../editor/CaptionPanel';
import VoiceTools from '../editor/VoiceTools';
import SoundPreview from '../editor/SoundPreview';
import '../editor/deskDock.css';
import Loader from '../components/Loader';
import AddingImages, { FillRest } from '../components/AddingImages';
import { applyMotion, clearMotion, motionsFor } from '../editor/presets';
import ImageFocus from '../editor/ImageFocus';
import { denoise } from '../audio/denoise';
import SizePanel from '../editor/SizePanel';
import OpacitySlider from '../editor/OpacitySlider';
import { CRASH_MESSAGE, crashedDuring } from '../cache/crashGuard';
import CanvasSheet from '../editor/CanvasSheet';
import FilterSheet from '../editor/FilterSheet';
import LookPicker from '../editor/LookPicker';
import { applyLook } from '../editor/filters';
import { LayerList, PresetPanel, QuickBar } from '../editor/Library';
import { ensureIds, magnet, mainOf } from '../editor/magnet';
import { Mixer, SFX, makeSfx, mixTracks, tracksFor } from '../audio/sounds';
import SoundPanel from '../editor/SoundPanel';
import {loadSong} from '../audio/library';
import SourceCut from '../editor/SourceCut';
import {makeCuts} from '../editor/sourceCuts';
import SoundTools, { SOUND_TOOLS } from '../editor/SoundTools';
import { reverseClip } from '../audio/mix';
import { cutToBeats } from '../editor/beatCut';
import { uid } from '../editor/useProject';
import { useVideos } from '../video/useVideos';

import { IMAGE_ACCEPT, VIDEO_ACCEPT, isImageFile, toUsableImage } from '../media/formats';
import { cleanLayer } from '../editor/cuts';
import { addVideoLayer, freezeAt } from '../video/videoClips';
import { Upload as ExportIcon, Wand2 as PresetIcon, Maximize as BigIcon, Minimize as SmallIcon } from 'lucide-react';
import { loadSaved, putProject, templateRecordId } from '../editor/projects';
import { useAutosave } from '../editor/useAutosave';
import FxPanel, { FX_MIME, EFFECTS } from '../editor/FxPanel';
import { cutsOf, removeTransition, setTransition } from '../editor/cuts';
import { applyGrade, pairsFor, placeEffect } from '../editor/transitions';
import { GRADES } from '../editor/schema';
import TemplatePage from './TemplatePage';
import ReelPlayer from '../components/ReelPlayer';
import MusicLibrary from '../editor/MusicLibrary';
import EntryGate, { reelOf } from '../editor/EntryGate';
import '../editor/editor.css';

const TEXT_STYLES = [['Title', 'YOUR TITLE', 0.12], ['Subtitle', 'Your subtitle', 0.06], ['Caption', 'Your caption', 0.038]];
const LAYOUT_KEY = 'motionstudio:layout:v2';
const DEFAULT_LAYOUT = { safeGuides: false, lw: 300, rw: 280, th: 230, left: true, right: true, zoom: 1, autoKey: true, vw: null };
const loadLayout = () => { try { return { ...DEFAULT_LAYOUT, ...JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') }; } catch { return DEFAULT_LAYOUT; } };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// keep in step with the compact media query in editor.css and responsive.css
const COMPACT = '(max-width: 900px), (max-height: 500px) and (pointer: coarse)';

/** Window size, updated on resize and rotate, so desktop panels can shrink to fit. */
function useViewport() {
    const read = () => (typeof window !== 'undefined' ? { w: window.innerWidth, h: window.innerHeight } : { w: 1280, h: 800 });
    const [v, set] = useState(read);
    useEffect(() => {
        const f = () => set(read());
        window.addEventListener('resize', f);
        return () => window.removeEventListener('resize', f);
    }, []);
    return v;
}

function useMobile() {
    const [m, setM] = useState(() => typeof window !== 'undefined' && window.matchMedia(COMPACT).matches);
    useEffect(() => {
        const q = window.matchMedia(COMPACT), f = () => setM(q.matches);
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

function UploadAudio({ onAdd }) {
    const [choose, staged] = useStagedAudio(onAdd);
    return (<>
        <label className="btn ghost sm" style={{ cursor: 'pointer', justifyContent: 'center' }}><Music size={14}/> Upload music or video<input type="file" hidden accept="audio/*,video/*" onChange={e => { const f = e.target.files[0]; e.target.value = ''; if (f) choose(f); }}/></label>
        {staged}
    </>);
}

// taps on these belong to a control or panel; anywhere else in the editor is empty space
const KEEP_SELECTION = 'button, input, select, textarea, label, a, summary, canvas, svg, dialog, [data-item], .ed-left, .ed-right, .ed-tsheet, .ed-dock, .ed-tl-bar, .ed-ruler, .ed-transport, .ed-split, .ed-grip, .ed-key, .ed-dot, .ed-kf';

export default function Editor() {
    const { id } = useParams();
    const [sp] = useSearchParams();
    // ?admin=1 only switches the UI on; the server still checks the login token on every save.
    return sp.get('admin') === '1' && hasToken() ? <AdminEditor key={id+':'+sp.get('shared')} shared={sp.get('shared')==='1'} id={id ?? ''} draftKey={sp.get('draft')}/> : <PublicEditor id={id ?? ''}/>;
}

function PublicEditor({ id }) {
    const { tpl: base, status } = useTemplateBody(id);
    const [slow,markSlow]=useState(false);
    useEffect(()=>{markSlow(false);if(status!=='loading')return;const timer=setTimeout(()=>markSlow(true),18000);return()=>clearTimeout(timer)},[id,status]);
    if(status==='loading'&&slow)return <div className="prose"><h1>Still waiting for this template</h1><p>The connection is taking longer than usual.</p><button className="btn" onClick={()=>window.location.reload()}>Retry</button> <Link to="/explore">Back to templates</Link></div>;
    if (status === 'loading')
        return <Loader text="Loading template…"/>;
    if (!base)
        return <div className="prose"><h1>{status === 'error' ? 'Could not load template' : 'Template not found'}</h1><Link to="/explore" className="btn">Back to templates</Link></div>;
    return <SavedTemplate key={base.id} base={base}/>;
}

function SavedTemplate({ base }) {
    const initial = useMemo(() => ({...base, imageLayers: (base.imageLayers || []).map(layer =>
        layer.vid != null ? layer : {...layer, fit: 'contain'}
    )}), [base]);
    const [sp] = useSearchParams();
    const p = sp.get('p'); // which project of this template; none = the first one
    const rid = templateRecordId(base.id) + (p ? `:${p}` : '');
    const [s, set] = useState(null);
    useEffect(() => {
        let on = true;
        const timer=setTimeout(()=>{if(on)set({rid,delayed:true})},12000);
        loadSaved(rid, p ? undefined : base.id).then(v => {clearTimeout(timer);if(on)set({ ...v, rid })},()=>{clearTimeout(timer);if(on)set({rid,delayed:true})});
        return () => { on = false;clearTimeout(timer); };
    }, [rid, p, base.id]);
    if(s?.rid===rid&&s.delayed)return <div className="prose"><h1>Waiting for your saved edit</h1><p>Close other EditMinute tabs and try again.</p><button className="btn" onClick={()=>window.location.reload()}>Retry</button> <Link to="/explore">Back to templates</Link></div>;
    if (s?.rid !== rid) return <Loader text="Loading your edit…"/>;
    const name = s.rec?.name ?? (p ? `${base.name}, ${new Date(parseInt(p, 36)).toLocaleString()}` : base.name);
    return <EditorInner key={rid} base={initial} saved={{ ...s, name, p }}/>;
}

/** The free editor (/studio/:pid): a saved blank project instead of a template. */
export function StudioEditor() {
    const { pid } = useParams();
    const [s, set] = useState({ pid: null, rec: null });
    useEffect(() => {
        let on = true;
        loadSaved(pid).then(({ rec, project }) => on && set({ pid, rec: rec && { ...rec, project } }));
        return () => { on = false; };
    }, [pid]);
    if (s.pid !== pid) return <Loader text="Loading project…"/>;
    if (!s.rec) return <div className="prose"><h1>Project not found</h1><p>It may have been deleted, or made in another browser.</p><Link to="/studio" className="btn">My projects</Link></div>;
    return <EditorInner key={pid} base={s.rec.project} studio={s.rec}/>;
}

/** Admin: loads the freshest copy straight from the admin API (never from a cache) and enables "Save to database". */
function AdminEditor({ id, draftKey,shared }) {
    const revision=useRef(null);
    const isDraft = id.startsWith('draft-');
    const [s, set] = useState({ status: 'loading', tpl: null, error: '', state: 'approved' });
    useEffect(() => {
        let on = true, state = 'approved';
        set({ status: 'loading', tpl: null, error: '', state });
        (shared ? call('/admin/assignments/'+id).then(r=>{revision.current=r.revision;return r.body}) : isDraft ? getTemplateBody(id) : call(`/admin/templates/${id}`).then(r => { state = r.status ?? 'approved'; return r.body; }))
            .then(tpl => { const bad = validateTemplate(tpl); if (on) set(bad ? { status: 'error', tpl: null, error: bad, state } : { status: 'ready', tpl, error: '', state }); })
            .catch(e => on && set({ status: e.status === 404 ? 'missing' : e.status === 401 ? 'auth' : 'error', tpl: null, error: e.message }));
        return () => { on = false; };
    }, [id, isDraft]);
    if (s.status === 'loading') return <Loader text="Loading template…"/>;
    if (!s.tpl) return <div className="prose"><h1>{s.status === 'auth' ? 'Admin session expired' : s.status === 'missing' ? 'Template not found' : 'Could not load template'}</h1><p>{s.status === 'auth' ? 'Log in again on the admin page, then reopen this template.' : s.error}</p><Link to="/admin" className="btn">Back to admin</Link></div>;
    return <EditorInner key={s.tpl.id} base={s.tpl} admin={{ revision, mode: shared?'shared':!isDraft ? 'live' : draftKey ? 'draft' : 'preview', id, draftKey, state: s.state }}/>;
}

function EditorInner({ base, admin = null, studio = null, saved: saved_ = null }) {
    const [query, setQuery] = useSearchParams();
    const onTemplatePage = !admin && !studio && query.get('edit') !== '1'; // ?edit=1 keeps the editor open after a refresh
    const [help,setHelp]=useState(false);
    const [importState,showImport]=useState(null);
    const importing=useRef(false);
    const [showSong,pickSong]=useState(false);
    const { project: tpl, commit, begin, end, undo, redo, reset, canUndo, canRedo, edited } = useProject(base, { saved: saved_?.project });
    const sm = useMemo(() => slotMap(base.requiredImages), [base.requiredImages]); // where every picture lives: photos, cutouts, extras
    const { slots, adding, load, loadInto, loadMany, addExtras, remove } = useSlots(base.requiredImages + Math.max(base.cutouts ?? 0, tpl.cutouts ?? 0), base.requiredImages, { demo: !studio, cutOf:i=>sm.isCut(i)?null:sm.cutOf(i), extra: { base: sm.extraBase, max: EXTRA_MAX } }); // empty slots start with built-in demo images (preview only); extras never do
    const mobile = useMobile(), screen = useViewport();
    const [layout, setLayout] = useState(loadLayout), [sheet, setSheet] = useState(null);
    const [showBar, setShowBar] = useState(false); // phone: the full timeline toolbar, opened from "More"
    const [tab, setTab] = useState('media');
    const [out, setOut] = useState({});
    const [dtab, setDtab] = useState('Filter');
    const [sel, setSelRaw] = useState(null), [trackKey, setTrackKey] = useState('scale');
    const [time, setTime] = useState(0), [playing, setPlaying] = useState(false), [pps, setPps] = useState(80), [over, setOver] = useState(-1);
    const [extension, setExtension] = useState('mp4');
    const [prog, setProg] = useState(null), [url, setUrl] = useState(null), [err, setErr] = useState(null), [msg, setMsg] = useState(null);
    const [userPresets, setUserPresetsState] = useState(loadUserPresets);
    const [fontTick, setFontTick] = useState(0);
    const abort = useRef(null), pick = useRef(null), target = useRef(0), clipboard = useRef(null), [hasClip, setHasClip] = useState(false);
    const cutPick = useRef(null), cutTarget = useRef(0);
    const [cutJobs, setCutJobs] = useState({}); // cutout index -> { phase, pct } while its background is being removed
    const running = useRef(new Set()), slotsRef = useRef(null), autoMade = useRef(new Map()), declined = useRef(new Map()); // autoMade: cutout k -> the photo file its cutout was made from; declined: k -> photo file we must not auto-process again
    const L = (patch) => setLayout(l => ({ ...l, ...patch }));
    useEffect(() => { try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout)); } catch { /* ignore */ } }, [layout]);

    // ---- save everything on this device (studio projects and template edits)
    const meta = admin ? null : studio ? { id: studio.id, name: studio.name, rec: studio } : { id: saved_.rid, name: saved_.name, templateId: base.id, rec: saved_.rec };
    const { restored, saved } = useAutosave({ meta, project: tpl, mediaId: base.id, slots, load, cutOf: sm.cutOf, autoMade, declined, edited });
    const minLength = Math.max(1, ...[...tpl.imageLayers, ...tpl.textLayers, ...(tpl.stickerLayers ?? []), ...(tpl.shapeLayers ?? []), ...(tpl.lineLayers ?? [])].map(l => l.end));

    const magnetOn = !admin && layout.mainTrack !== false; // InShot-style main track, unless switched off under More
    // InShot-style insert: new media attaches right after the clip under the playhead (on a cut it goes into the cut)
    const slotAt = (d, t) => { const main = mainOf(d.imageLayers), c = main.find(l => t >= l.start && t < l.end - 0.001 && (t > l.start + 0.05 || l.start < 0.05)); return c ? c.end : Math.min(t, Math.max(0, ...main.map(l => l.end))); };
    const makeRoom = (d, at, len) => mainOf(d.imageLayers).forEach(l => { if ((l.start + l.end) / 2 >= at) { l.start = +(l.start + len).toFixed(3); l.end = +(l.end + len).toFixed(3); } });
    // ---- magnetic main track: every edit (or finished drag) re-packs the photos as part of the same undo step
    const gestureFrom = useRef(null), tplNow = useRef(tpl);
    tplNow.current = tpl;
    const commitM = useCallback((fn, mergeKey) => {
        if (!magnetOn) return commit(fn, mergeKey);
        commit(d => { ensureIds(d); const before = JSON.parse(JSON.stringify(d)); fn(d); ensureIds(d); magnet(d, before); }, mergeKey);
    }, [commit, magnetOn]);
    const beginM = () => { gestureFrom.current = JSON.parse(JSON.stringify(tplNow.current)); begin(); };
    const endM = () => {
        const from = gestureFrom.current;
        if (magnetOn && from) commit(d => { ensureIds(from); ensureIds(d); magnet(d, from); });
        gestureFrom.current = null; end();
    };
    function toggleOverlay() {
        const i = selOk.i;
        commitM(d => {
            const l = d.imageLayers[i];
            if (l.row) {
                delete l.row;
                if (!magnetOn) { const len = l.end - l.start, at = Math.max(0, ...mainOf(d.imageLayers.filter(x => x !== l)).map(x => x.end)); l.start = +at.toFixed(3); l.end = +(at + len).toFixed(3); d.duration = Math.max(d.duration, l.end); }
            } else {
                if (!magnetOn) for (const c of cutsOf(d)) if (c.id && (c.a === i || c.b === i)) removeTransition(d, c.a, c.b);
                l.row = -1;
            }
        });
    }
    function toggleMagnet() {
        if (magnetOn) return L({ mainTrack: false });
        L({ mainTrack: true });
        commit(d => { ensureIds(d); magnet(d, JSON.parse(JSON.stringify(d))); });
    }

    // ---- adding photos and text from the library (drag onto the timeline, or click to add at the playhead)
    function addPhoto(slot, at) {
        let ni = -1;
        commitM(d => {
            const len = 5, start = slotAt(d, at);
            makeRoom(d, start, len);
            ni = addLayer(d, 'image', 0);
            Object.assign(d.imageLayers[ni], { slot, start: +start.toFixed(3), end: +(start + len).toFixed(3) });
            d.duration = Math.max(d.duration, ...d.imageLayers.map(l => l.end));
        });
        setSel({ kind: 'image', i: ni });
    }
    // A new layer on top showing the background-removed version of photo k. Plain commit: the magnet would push it off the clip it covers.
    // k = the photo's slot: a template photo or an extra (see hooks/slotMap.js)
    function addCutout(k) {
        let ni = -1;
        commit(d => {
            ni = addLayer(d, 'image', 0);
            const l = d.imageLayers[ni], start = +clamp(time, 0, Math.max(0, d.duration - 2)).toFixed(3);
            Object.assign(l, cutoutLayer(sm, k, start, +Math.min(d.duration, start + 2).toFixed(3)));
            if (sm.kind(k) === 'photo') d.cutouts = Math.max(d.cutouts ?? 0, k + 1); // only template photos use the template's cutout count
        });
        declined.current.delete(k); setPlaying(false); setSel({ kind: 'image', i: ni });
        setMsg(`Added a cutout of ${sm.label(k).toLowerCase()}. Drag it to place it.`);
    }
    function addStyledText(n, at) {
        const [, text, scale] = TEXT_STYLES[n];
        let ni = -1;
        commit(d => {
            ni = addLayer(d, 'text', +clamp(at, 0, Math.max(0, d.duration - 0.5)).toFixed(3));
            const l = d.textLayers[ni];
            l.text = text; l.size = Math.round(d.height * scale); l.end = Math.min(d.duration, l.end);
            if (n === 2) l.y = Math.round(d.height * 0.85);
        });
        setSel({ kind: 'text', i: ni });
    }
    const dragItem = (type, id) => (e) => { e.dataTransfer.setData(FX_MIME, JSON.stringify({ type, id })); e.dataTransfer.effectAllowed = 'copy'; };

    // ---- music
    const [audioBuf, setAudioBuf] = useState(null), [muted, setMuted] = useState(false);
    const pv = useRef(new Mixer()), timeRef = useRef(0), mobileRef = useRef(mobile), loopRef = useRef(null); // loopRef: {a, b} = replay this stretch again and again (set when an effect is added, cleared on pause)
    mobileRef.current = mobile;
    const peaksArr = useMemo(() => (audioBuf ? makePeaks(audioBuf) : null), [audioBuf]);
    const [selKey, setSelKey] = useState(null); // the selected keyframe: { kind, i, track, idx }

    const setUserPresets = (l) => { setUserPresetsState(l); saveUserPresets(l); };
    const [picked, setPicked] = useState([]); // every selected clip; `sel` is the one the inspector edits
    const [cutSel, setCutSel] = useState(null), [txDur, setTxDur] = useState(0.6), [txAll, setTxAll] = useState(false);
    const setSel = useCallback((s) => {
        setCutSel(null);
        setSelRaw(s); setSelKey(null); setPicked(s && s.kind !== 'scene' ? [s] : []);
        if (s?.kind === 'audio' || s?.kind === 'sound') { setTab('audio'); setLayout(l => (l.left ? l : { ...l, left: true })); return; } // phone: tapping a track never covers the timeline; the Edit button opens its panel
        const tracks = s && s.kind !== 'scene' ? KINDS[s.kind]?.tracks : SCENE_TRACKS;
        if (tracks?.length) setTrackKey(k => (tracks.some(t => t.k === k) ? k : tracks[0].k));
    }, []);
    // undo / delete can leave the selection pointing at nothing
    const selOk = useMemo(() => (!sel ? null : sel.kind === 'audio' ? (tpl.audio ? sel : null) : sel.kind === 'scene' ? sel : tpl[KINDS[sel.kind].list]?.[sel.i] ? sel : null), [sel, tpl]);
    const items = useMemo(() => {
        if (!selOk || selOk.kind === 'scene') return [];
        const live_ = picked.filter(it => getLayer(tpl, it));
        return has(live_, selOk) ? live_ : [selOk];
    }, [picked, selOk, tpl]);
    const selectItems = useCallback((list) => { setCutSel(null); setPicked(list); setSelRaw(list[list.length - 1] ?? null); setSelKey(null); }, []);
    const selKeyOk = selKey && selOk && selOk.kind === selKey.kind && selOk.i === selKey.i && keyAt(tpl, selKey) ? selKey : null;

    useEffect(() => { // reopen a saved project: fetch its music back from this device
        if (tpl.audio && !audioBuf) loadAudio(base.id).then(b => b && decodeFile(b)).then(buf => buf && setAudioBuf(buf)).catch(() => { });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    // Any audio file OR any video file: the music is pulled out of it (see audio/extract.js).
    const progressMsg = (name) => (p) => setMsg(`Extracting sound from “${name}”… ${Math.round(p * 100)}%`);
    async function importAudio(file, track, cut, replace = false) { // replace: the template's one song (popup / template page); otherwise another track. track = a song from our library: only its id is saved, so templates can keep it
        try {
            setMsg(`Reading “${file.name}”…`);
            const { buffer: buf, blob } = cut ?? await extractAudio(file, { onProgress: progressMsg(file.name) });
            if (!admin || track || cut) { // visitors and studio: every song is a normal clip, so all edit tools work on it
                const src = track ? `lib:${track.id}` : uid('file'), title = track?.name ?? baseName(file.name);
                if (!track && !await saveAudio(`${base.id}:${src}`, blob)) throw Error('Unable to save music. Check browser storage.');
                keep(src, buf);
                let ni = -1;
                commit(d => {
                    if (replace) { delete d.audio; d.audioClips = (d.audioClips ?? []).filter(c => !String(c.id).startsWith('music')); }
                    const list = (d.audioClips ??= []), start = replace ? 0 : +clamp(time, 0, Math.max(0, d.duration - 0.05)).toFixed(3);
                    const loop = replace && !!track, end = loop ? d.duration : replace ? Math.min(d.duration, buf.duration) : start + buf.duration; // added tracks keep their full length, even past the video
                    list.push({ id: uid(replace ? 'music' : 'sound'), src, name: title, start, ...(loop ? { loop: true } : {}), end: +end.toFixed(3), offset: 0, fileDuration: +buf.duration.toFixed(3), volume: 1, fadeIn: 0, fadeOut: 0 });
                    ni = list.length - 1;
                    if(cut){
                        const source=list.pop();
                        const limit=start+buf.duration;
                        list.push(...makeCuts({...source,end:limit},cut.parts,limit,buf.duration,uid));
                    }
                });
                setSel({ kind: 'sound', i: ni }); setMsg(`Added “${title}”. Split, speed, effects and more are in the Audio tab.`);
                return;
            }
            setAudioBuf(buf); saveAudio(base.id, blob); // for a video this stores only its sound, not the whole video
            const name = isVideoFile(file) ? `${baseName(file.name)} (music)` : file.name;
            commit(d => { d.audio = { name, start: 0, trimStart: 0, trimEnd: +buf.duration.toFixed(2), fileDuration: +buf.duration.toFixed(2), volume: 1, fadeIn: 0, fadeOut: 0 }; });
            setMsg(`Added “${name}” (${buf.duration.toFixed(1)}s). Use “Detect beats” in the Audio tab to sync effects to it.`);
        } catch (e) { setMsg(e.message); return false; }
    }
    function removeAudio() { commit(d => { delete d.audio; }); setAudioBuf(null); deleteAudio(base.id); setSelRaw(r => (r?.kind === 'audio' ? null : r)); }

    // ---- video clips (files stay on this device)
    const videos = useVideos(base.id, tpl, Math.min(time, tpl.duration - 1 / tpl.fps), playing);
    // returns the time the new clip ends, so several videos can be placed one after another
    async function addVideo(file, at) {
        if (admin) { setMsg('Videos stay on your device, so they can’t be saved into a template. Use photos in admin mode.'); return at; }
        try {
            setMsg(`Loading “${file.name}”…`);
            const info = await videos.add(file, uid('video'));
            let ni = -1;
            commitM(d => {
                at = slotAt(d, at);
                makeRoom(d, at, info.duration);
                ni = addVideoLayer(d, info, at, uid('vclip'));
            });
            setSel({ kind: 'image', i: ni }); setMsg(null);
            return at + info.duration;
        } catch (e) {
            // this browser cannot play the video (MKV, AVI, WMV, HEVC...), but its sound can still be used as music
            try { await importSound(file, at); setMsg(`This browser can’t play that video, so only its sound was added as music. (${e.message})`); } catch { setMsg(e.message); }
            return at;
        }
    }
    async function addVideos(files, at) { // several videos at once: each starts where the previous one ends
        let t = at;
        for (const f of files) t = await addVideo(f, t);
        return t;
    }
    async function addMedia(files) { // videos first, so the pictures land after them
        files = await classifyMedia(files);
        const vids = files.filter(f => !isImageFile(f)), pics = files.filter(isImageFile);
        const after = vids.length ? await addVideos(vids, time) : time;
        if (pics.length) await addMoreImages(pics, after);
    }
    // picture-in-picture: goes on its own row above the main track, starting at the playhead
    async function addOverlay(files) {
        files = await classifyMedia(files);
        const at = +time.toFixed(3), put = (d, i) => { d.imageLayers[i].row = -1; d.duration = Math.max(d.duration, d.imageLayers[i].end); };
        for (const f of files.filter(f => !isImageFile(f))) {
            try { const info = await videos.add(f, uid('video')); commit(d => put(d, addVideoLayer(d, info, at, uid('vclip')))); } catch (e) { setMsg(e.message); }
        }
        const used = await addExtras(files.filter(isImageFile));
        if (used.length) commit(d => { for (const slot of used) { const i = addLayer(d, 'image', 0); Object.assign(d.imageLayers[i], { slot, start: at, end: +(at + 5).toFixed(3) }); put(d, i); } });
    }
    const addSticker = (asset) => {
        let ni = -1;
        if(asset?.src)primeSticker(asset.src,asset.image);
        commit(d => {
            ni = addLayer(d, 'sticker', +Math.min(time, Math.max(0, d.duration - 0.5)).toFixed(2));
            const l = d.stickerLayers[ni];
            l.end = Math.min(d.duration, l.start + (asset ? 3 : 1.7));
            if (!asset) return;
            delete l.arrow; delete l.heart; l.stickerName=asset.name;
            const size=Math.round(Math.min(d.width,d.height)*(asset.aspect < 1 ? .56 : .25));
            Object.assign(l, asset.src ? {kind:'image',src:asset.src,aspect:asset.aspect} : {kind:'emoji',emoji:asset.emoji},
                {size}, stickerMotion(asset.mode,l.end-l.start));
        });
        setSheet(null); setSel({ kind: 'sticker', i: ni });
    };
    const openStickers = () => { setPlaying(false); setSel(null); setSheet('stickers'); };
    useEffect(() => { const pause = () => setPlaying(false); window.addEventListener('preview-start', pause); return () => window.removeEventListener('preview-start', pause); }, []);
    useEffect(() => { if (playing) stopPreview(); }, [playing]);
    async function addMoreImages(files, from = time) {
        files = await classifyMedia(files);
        const n = files.filter(isImageFile).length;
        if (!n) return setMsg('Choose pictures.');
        const used = await addExtras(files);
        // straight onto the main track, one after another, after the last clip
        if (used.length) commitM(d => {
            let at = slotAt(d, from);
            makeRoom(d, at, 5 * used.length);
            for (const slot of used) {
                const l = d.imageLayers[addLayer(d, 'image', 0)];
                Object.assign(l, { slot, start: +at.toFixed(3), end: +(at + 5).toFixed(3) });
                at += 5;
            }
            const only = d.imageLayers.length === used.length && !d.textLayers?.length && !d.audioClips?.length && !d.audio; // a new project is as long as its photos
            const end = Math.max(...d.imageLayers.map(l => l.end));
            d.duration = only ? end : Math.max(d.duration, end);
        });
        setMsg(used.length < n ? `Added ${used.length} of ${n} pictures. Check the ${EXTRA_MAX}-image limit or try a JPEG copy.` : `Added ${used.length} extra ${used.length === 1 ? 'image' : 'images'}. They are on the timeline.`);
    }
    /** Turns the sound of a video clip already on the timeline into a music clip (or downloads it). */
    function clipSoundAsMusic(l) {
        const buf = videos.files[l.vid]?.audio;
        if (!buf) return setMsg('This video has no sound.');
        const src = uid('file'), name = `${baseName(l.name ?? 'video')} (music)`;
        if (l.curve || l.freeze) return setMsg('Use constant speed before extracting audio, or save the source audio file.');
        const index=tpl.imageLayers.indexOf(l);
        if(index<0)return;
        let added;
        keep(src,buf);
        commit(d=>{added=detachClip(d,index,{id:uid('sound'),src,name,fileDuration:buf.duration})});
        setPlaying(false);setSel({kind:'sound',i:added});
        setMsg('Audio extracted. The original clip is muted.');
        saveAudio(base.id+':'+src,bufferToWav(buf)).then(ok=>{
            if(!ok)setMsg('Audio is available for this session only. Check browser storage.');
        });
    }
    async function saveClipSound(l, format) {
        const buf = videos.files[l.vid]?.audio;
        if (!buf) return setMsg('This video has no sound.');
        try {
            setMsg(`Preparing ${format.toUpperCase()}…`);
            const blob = format === 'wav' ? bufferToWav(buf) : await exportAudioFile(buf, { format });
            downloadBlob(blob, `${baseName(l.name ?? 'video')}.${format}`); setMsg(null);
        } catch (e) { setMsg(e.message); }
    }
    const videoClip = selOk?.kind === 'image' && tpl.imageLayers[selOk.i]?.vid ? tpl.imageLayers[selOk.i] : null;


    // ---- extra music + sound effects
    const [buffers_, setBuffers] = useState({});
    const keep = (src, buf) => buf && setBuffers(b => ({ ...b, [src]: buf }));
    const srcKey = (tpl.audioClips ?? []).map(c => c.src).join();
    useEffect(() => { // rebuild built-in effects and reload saved files
        for (const src of new Set(srcKey.split(',').filter(Boolean))) {
            if (buffers_[src]) continue;
            if (src.startsWith('sfx:')) keep(src, makeSfx(src.slice(4)));
            else (src.startsWith('lib:') ? loadSong(src.slice(4)) : loadAudio(`${base.id}:${src}`)).then(b => b && decodeFile(b)).then(buf => buf?keep(src, buf):report('audio')).catch(() => report('audio'));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [srcKey]);
    // The music becomes a normal sound clip. The saved music file stays, so Undo works.
    // liftMusic() prepares the file and returns a draft mutator that does the conversion and returns the new clip's index
    // (null when the music file is not loaded). Split / Duplicate call it so music edits exactly like any other clip.
    function liftMusic() {
        const a = tpl.audio; if (!a) return null;
        if (!audioBuf) { setMsg('The music file isn’t loaded on this device. Press Replace in the Audio tab and choose it again.'); return null; }
        const src = uid('file');
        keep(src, audioBuf); saveAudio(`${base.id}:${src}`, bufferToWav(audioBuf));
        return (d) => {
            const m = d.audio, list = (d.audioClips ??= []), start = +clamp(m.start, 0, Math.max(0, d.duration - 0.05)).toFixed(3);
            list.push({ id: uid('sound'), src, name: m.name, start, end: +Math.min(d.duration, start + clipLen(m)).toFixed(3), offset: m.trimStart ?? 0, fileDuration: m.fileDuration, volume: m.volume ?? 1, fadeIn: m.fadeIn ?? 0, fadeOut: m.fadeOut ?? 0 });
            delete d.audio;
            return list.length - 1;
        };
    }
    const [cutTrack,setCutTrack]=useState(null);
    function openSourceCut(){
        const main=selOk?.kind==='audio';
        const clip=main?{...tpl.audio,start:tpl.audio.start??0,end:(tpl.audio.start??0)+clipLen(tpl.audio),offset:tpl.audio.trimStart??0}:tpl.audioClips?.[selOk?.i];
        if(!clip)return;
        const buffer=main?audioBuf:allBuffers[clip.src];
        if(!buffer)return setMsg('Load the original audio before cutting this track.');
        if(Math.min(clip.end,tpl.duration)-clip.start<.05||buffer.duration/(clip.speed??1)<.05)
            return setMsg('Move the clip inside the video and leave at least 0.05 seconds.');
        setPlaying(false);setSheet(null);setCutTrack({main,clip,buffer,index:selOk.i});
    }
    function applySourceCut(parts,free=false){
        const {main,clip,buffer,index}=cutTrack;
        const lift=main?liftMusic():null;
        if(main&&!lift)return;
        let at=index;
        commit(d=>{
            if(main)at=lift(d);
            const original=d.audioClips[at];
            if(!main&&original?.id!==clip.id)return;
            const limit=free?Math.max(original.end,original.start+buffer.duration/(original.speed??1)):d.duration;
            const cuts=makeCuts(free?{...original,end:limit}:original,parts,limit,buffer.duration,uid);
            d.audioClips.splice(at,1,...cuts);
        });
        setCutTrack(null);setTime(clip.start);setSel({kind:'sound',i:at});
    }
    function musicToClip() {
        const lift = liftMusic(); if (!lift) return;
        let ni = -1;
        commit(d => { ni = lift(d); });
        setSel({ kind: 'sound', i: ni });
    }
    function clipBeats(c) {
        const buf = allBuffers[c.src]; if (!buf) return setMsg('This sound isn’t loaded yet. Add it again.');
        const sp = c.speed ?? 1, off = c.offset ?? 0;
        const found = detectFromBuffer(buf, { sensitivity: 1.5 }).map(t => +(c.start + ((c.reverse ? buf.duration - t : t) - off) / sp).toFixed(2)).filter(t => t >= c.start && t <= c.end).sort((a, b) => a - b);
        commit(d => { d.beats = found; });
        setMsg(found.length ? `Found ${found.length} beats.` : 'No clear beats found. Tap B to add them yourself.');
    }
    function placeSound(src, name, length, at) {
        let ni = -1;
        commit(d => {
            const list = (d.audioClips ??= []), start = +clamp(at, 0, Math.max(0, d.duration - 0.05)).toFixed(3);
            list.push({ id: uid('sound'), src, name, start, end: +(start + length).toFixed(3), offset: 0, fileDuration: +length.toFixed(3), volume: 1, fadeIn: 0, fadeOut: 0 });
            ni = list.length - 1;
        });
        setSel({ kind: 'sound', i: ni });
    }
    async function importSound(file, at) {
        try {
            setMsg(`Reading “${file.name}”…`);
            const { buffer: buf, blob } = await extractAudio(file, { onProgress: progressMsg(file.name) }), src = uid('file');
            const name = isVideoFile(file) ? `${baseName(file.name)} (music)` : file.name;
            if (!await saveAudio(`${base.id}:${src}`, blob)) throw Error('Unable to save music. Check browser storage.');
            keep(src, buf); placeSound(src, name, buf.duration, at); setMsg(null);
        } catch (e) { setMsg(e.message); return false; }
    }
    const addSfx = (id, at) => { const s = SFX.find(x => x.id === id); placeSound(`sfx:${id}`, s.name, s.len, at); };
    function beatCut(step) {
        const error = cutToBeats(JSON.parse(JSON.stringify(tpl)), step);
        if (error) return setMsg(error);
        commit(d => { cutToBeats(d, step); });
        setMsg('Photo cuts now land on the beats.');
    }

    const allBuffers = useMemo(() => ({ ...buffers_, ...Object.fromEntries(Object.entries(videos.files).map(([k, f]) => [k, f.audio])) }), [buffers_, videos.files]);

    // custom canvas fonts must be loaded before drawing / exporting
    useEffect(() => { Promise.all((tpl.fonts ?? []).map(f => document.fonts.load(f))).then(() => setFontTick(n => n + 1)).catch(() => { }); }, [tpl.fonts]);
    useEffect(() => { // fonts picked in the inspector
        const used = [...new Set((tpl.textLayers ?? []).map(l => l.font).filter(Boolean))];
        Promise.all(used.map(f => document.fonts.load(`400 100px ${f}`))).then(() => setFontTick(n => n + 1)).catch(() => { });
    }, [tpl.textLayers]);

    const slotSources = useMemo(() => slots.map(s => s?.bitmap), [slots]);
    const exportSources = useMemo(() => slots.map(s => (s && !s.demo ? s.bitmap : undefined)), [slots]); // demo images are never rendered into an export
    const slotThumbs = useMemo(() => slots.map(s => s?.url), [slots]);
    const stageSources = useMemo(() => Object.assign([...slotSources], { video: videos.frame }), [slotSources, videos.frame, videos.files]);
    const timelineThumbs = useMemo(() => Object.assign([...slotThumbs], Object.fromEntries(Object.entries(videos.files).map(([k, f]) => [k, f.thumb]))), [slotThumbs, videos.files]);

    timeRef.current = time;
    const audioKey = JSON.stringify([tpl.audio ?? null, tpl.audioClips ?? [], (tpl.imageLayers ?? []).filter(l => l.vid)]);
    useEffect(() => { // playback: the clock drives the playhead and keeps the music in sync
        if (!playing) { loopRef.current = null; pv.current.stop(); return; }
        const sounds = tracksFor(tpl, audioBuf, allBuffers);
        pv.current.play(sounds, timeRef.current, muted);
        let last = performance.now(), raf = 0;
        const tick = (n) => {
            const dt = (n - last) / 1000; last = n;
            let t = timeRef.current + dt, wrapped = false;
            const lp = loopRef.current;
            if (lp && t >= lp.b) { t = lp.a; wrapped = true; } // effect preview: play the same stretch again and again
            else if (t >= tpl.duration) { t = 0; wrapped = true; }
            timeRef.current = t; setTime(t);
            if (wrapped || (pv.current.active && Math.abs(pv.current.projectTime() - t) > 0.2)) pv.current.play(sounds, t, muted);
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => { cancelAnimationFrame(raf); pv.current.stop(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playing, tpl.duration, audioBuf, allBuffers, muted, audioKey]);
    useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

    // ---- layer + keyframe actions (toolbar buttons AND keyboard shortcuts share these)
    const live = useRef({});
    live.current = { under: () => { const t = live.current.time, m = tpl.imageLayers.findIndex(l => !l.row && canSplit(l, t)), i = m < 0 ? tpl.imageLayers.findIndex(l => canSplit(l, t)) : m; return i < 0 ? [] : [{ kind: 'image', i }]; }, tpl, items, sel: selOk, selKey: selKeyOk, time, trackKey, autoKey: layout.autoKey, removeAudio, liftMusic };
    const act = useMemo(() => {
        const cur = () => { const { tpl: p, sel: s } = live.current; return s && s.kind !== 'scene' && s.kind !== 'audio' ? { s, layer: p[KINDS[s.kind].list][s.i] } : null; };
        const stepFrame = () => 1 / live.current.tpl.fps;
        const a = {
            // music is a single special clip; Split / Duplicate first turn it into a normal sound clip, then work like on any clip
            split() {
                const L = live.current, t = +L.time.toFixed(3), m = L.tpl.audio;
                const hit = L.items.some(it => it.kind === 'audio' || canSplit(getLayer(L.tpl, it), t)), here = hit ? [] : L.under();
                let many = hit || !here.length ? L.items : here;
                const musicCut = !!m && many.some(it => it.kind === 'audio') && t > (m.start ?? 0) + 0.05 && t < (m.start ?? 0) + clipLen(m) - 0.05;
                many = many.filter(it => it.kind !== 'audio' || musicCut);
                if (!many.length) return;
                const lift = musicCut ? L.liftMusic() : null;
                if (musicCut && !lift) return;
                if (many.length > 1 || musicCut || many !== L.items) { let out = []; commitM(d => { const idx = lift ? lift(d) : -1; out = splitMany(d, many.map(it => (it.kind === 'audio' ? { kind: 'sound', i: idx } : it)), t); }); selectItems(out); return; }
                const c = cur(); if (!c || c.s.kind === 'effect' || !canSplit(c.layer, t)) return;
                let ni = -1; commitM(d => { ni = splitLayer(d, c.s.kind, c.s.i, t); });
                setSel({ kind: c.s.kind, i: ni });
            },
            dup() {
                const L = live.current, many = L.items;
                if (many.some(it => it.kind === 'audio')) {
                    const lift = L.liftMusic(); if (!lift) return;
                    let out = []; commitM(d => { const idx = lift(d); out = duplicateMany(d, many.map(it => (it.kind === 'audio' ? { kind: 'sound', i: idx } : it))); }); selectItems(out); return;
                }
                if (many.length > 1) { let out = []; commitM(d => { out = duplicateMany(d, many); }); selectItems(out); return; }
                const c = cur(); if (!c) return; let ni = -1; commitM(d => { ni = duplicateLayer(d, c.s.kind, c.s.i); }); setSel({ kind: c.s.kind, i: ni });
            },
            del() { const many = live.current.items; if (many.length > 1) { commitM(d => deleteMany(d, many)); setSel(null); return; } if (live.current.sel?.kind === 'audio') { live.current.removeAudio(); return; } const c = cur(); if (!c) return; commitM(d => removeLayer(d, c.s.kind, c.s.i)); setSelRaw(null); setSelKey(null); },
            ripple() { const many = live.current.items; if (!many.length) return; commitM(d => rippleDelete(d, many)); setSel(null); },
            trim(side) { const L = live.current, t = L.time, hit = L.items.some(it => it.kind === 'audio' || canSplit(getLayer(L.tpl, it), t)), here = hit ? [] : L.under(), many = hit || !here.length ? L.items : here; if (many.length) commitM(d => trimTo(d, many, +t.toFixed(3), side)); },
            selectAll() { const p = live.current.tpl; selectItems([...Object.entries(KINDS).flatMap(([kind, k]) => (p[k.list] ?? []).map((_, i) => ({ kind, i }))), ...(p.audio ? [{ kind: 'audio' }] : [])]); },
            hide() { const many = live.current.items; if (many.length > 1) { commitM(d => hideMany(d, many)); return; } const c = cur(); if (!c) return; commitM(d => { const l = d[KINDS[c.s.kind].list][c.s.i]; if (l.hidden) delete l.hidden; else l.hidden = true; }); },
            copy() {
                const { tpl: p, items: many } = live.current, list = many.filter(it => it.kind !== 'audio').map(it => ({ kind: it.kind, layer: JSON.parse(JSON.stringify(cleanLayer(p, it.kind, it.i))) }));
                if (!list.length) return false;
                clipboard.current = list; setHasClip(true); setMsg('Copied. Move the playhead, then tap Paste.'); return true;
            },
            paste() {
                const cb = clipboard.current; if (!cb) return false;
                const first = Math.min(...cb.map(c => c.layer.start ?? 0)), t = +live.current.time.toFixed(3), out = [];
                commitM(d => { out.length = 0; for (const c of cb) out.push({ kind: c.kind, i: pasteLayer(d, c.kind, c.layer, +(t + (c.layer.start ?? 0) - first).toFixed(3)) }); });
                selectItems(out); return true;
            },
            // arrow keys: move the selected element by 1px (Shift = 10px). Honours auto-key like dragging does.
            nudge(dx, dy) {
                const c = cur(), { tpl: p, time: t, autoKey } = live.current;
                if (!c || !['text', 'image', 'sticker', 'line', 'shape'].includes(c.s.kind)) return false;
                const snap = JSON.parse(JSON.stringify(c.layer)), lt = clamp(t - c.layer.start, 0, c.layer.end - c.layer.start);
                commitM(d => moveLayer(d[KINDS[c.s.kind].list][c.s.i], c.s.kind, snap, dx, dy, p.width, p.height, { lt, autoKey }), `nudge-${c.s.kind}-${c.s.i}`);
                return true;
            },
            // ---- keyframes
            keyDelAt(k) { commitM(d => deleteKey(d, k)); setSelKey(null); },
            keyDel() { const k = live.current.selKey; if (k) a.keyDelAt(k); },
            keyToggle() {
                const { sel: s, time: t, trackKey: tk } = live.current;
                if (!s || s.kind === 'audio' || s.kind === 'effect' || !tracksOf(s.kind).some(x => x.k === tk)) return;
                commitM(d => { toggleKeyAt(d, s.kind, s.i, tk, t); });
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
    }, [commitM, setSel, selectItems]);

    // keyboard: Space play/pause · Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y undo/redo · S split · Del delete (a selected keyframe first) · Ctrl+D duplicate
    //           Ctrl+C / Ctrl+V copy/paste layer · arrows nudge the selected element (Shift = 10px), or step a frame when nothing is selected
    //           Alt+← / Alt+→ or , / . always step a frame · K add/remove keyframe · Q / E previous / next keyframe · B tap a beat · Home / End · Esc deselect
    // Install shortcuts in the same commit as the timeline, before the first visible frame.
    useLayoutEffect(() => {
        const onKey = (e) => {
            const el = e.target, tag = el.tagName;
            if (document.querySelector('.ms-help[open]') || el.closest?.('dialog[open]') || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) return;
            const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase(), { tpl: p, sel: s, selKey: sk } = live.current;
            const seek = (fn) => { e.preventDefault(); setPlaying(false); setTime(t => clamp(fn(t), 0, p.duration - 1 / p.fps)); };
            if (e.code === 'Space') { e.preventDefault(); setPlaying(v => !v); }
            else if (mod && key === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
            else if (mod && key === 'y') { e.preventDefault(); redo(); }
            else if (mod && key === 'a') { e.preventDefault(); act.selectAll(); }
            else if (!mod && e.key === '[') { e.preventDefault(); act.trim('start'); }
            else if (!mod && e.key === ']') { e.preventDefault(); act.trim('end'); }
            else if (e.shiftKey && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); act.ripple(); }
            else if (mod && key === 'd') { e.preventDefault(); act.dup(); }
            else if (mod && key === 'c') { if (act.copy()) e.preventDefault(); }
            else if (mod && key === 'v') { if (act.paste()) e.preventDefault(); }
            else if (!mod && !e.altKey && key === 's') { e.preventDefault(); act.split(); }
            else if (!mod && key === 'k') { e.preventDefault(); act.keyToggle(); }
            else if (!mod && key === 'q') { e.preventDefault(); act.keyJump(-1); }
            else if (!mod && key === 'e') { e.preventDefault(); act.keyJump(1); }
            else if (!mod && key === 'b' && (p.audio || p.audioClips?.length)) commit(d => { d.beats = [...new Set([...(d.beats ?? []), +timeRef.current.toFixed(2)])].sort((x, y) => x - y); }); // tap beats while playing
            else if (e.key === 'Delete' || e.key === 'Backspace') { if (sk) { e.preventDefault(); act.keyDel(); } else if (s && s.kind !== 'scene') { e.preventDefault(); act.del(); } }
            else if (e.key === 'Escape') { if (sk) setSelKey(null); else setSel(null); }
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
    const addText = () => { let ni = -1; commit(d => { ni = addLayer(d, 'text', +time.toFixed(2)); }); setSel({ kind: 'text', i: ni }); if (mobile) setSheet('text'); };

    // ---- photos / cutouts
    const filled = slots.slice(0, base.requiredImages).filter(s => s && !s.demo).length, ready = tpl.imageLayers.every(l => l.vid || sm.kind(l.slot) !== 'photo' || !slots[l.slot]?.demo); // only template photos must be replaced; cutouts and extras never block an export
    const cutBase = sm.R, cutCount = tpl.cutouts ?? 0;
    // only the photos some layer actually shows as a cutout are processed
    const cutNeeded = neededPhotos(tpl.imageLayers, sm); // photo slots (template photos and extras)
    // on: the layer shows the cutout of its photo (fallback = the plain photo until it is ready). off: the plain photo again.
    function setCutout(on, all) {
        if (on) declined.current.clear();
        commit(d => { switchCutout(d, sm, on, all ? null : sel.i); });
    }
    const extraSlots = Array.from({ length: EXTRA_MAX }, (_, j) => sm.extraBase + j).filter(i => slots[i]); // extras the user added
    const videoList = tpl.imageLayers.map((l, i) => ({ l, i })).filter(({ l }) => l.vid); // every video clip on the photo track, in layer order
    slotsRef.current = slots;
    const busyCount = Object.keys(cutJobs).length;
    const cutLabel = (j) => j.phase === 'queued' ? 'Waiting…' : j.phase === 'download' ? `Model ${j.pct}%` : j.phase === 'process' ? `${j.pct}%` : 'Preparing…';
    async function autoRemove(k, manual = false) {
        const src = slots[k]; if (!src || src.demo || !src.file || running.current.has(k)) return;
        if (manual) declined.current.delete(k);
        if (!manual && crashedDuring === 'cutout') { declined.current.set(k, src.file); setErr(CRASH_MESSAGE); return; } // don't crash again in a loop
        running.current.add(k); setErr(null);
        setCutJobs(j => ({ ...j, [k]: { phase: 'queued', pct: 0 } }));
        try {
            const out = await removeBg(src.file, p => setCutJobs(j => (j[k] ? { ...j, [k]: p } : j)));
            if (slotsRef.current[k]?.file === src.file) { if (!await load(sm.cutOf(k), out, {index:k,file:src.file})) throw Error('Could not open the cutout.');
                if(slotsRef.current[k]?.file===src.file)autoMade.current.set(k,src.file); } // skip if the photo was replaced or removed meanwhile
         } catch (e) { if(slotsRef.current[k]?.file===src.file){declined.current.set(k, src.file); setErr('Background removal failed: ' + e.message);} }
        running.current.delete(k);
        setCutJobs(j => { const n = { ...j }; delete n[k]; return n; });
    }
    // Direct cutout uploads may already be transparent. Keep those masks intact.
    async function replaceCutout(k,file) {
        if(running.current.has(k))return;
        const original=slotsRef.current[k]?.file;
        running.current.add(k);
        const progress=state=>setCutJobs(j=>({...j,[k]:state}));
        progress({phase:'prepare',pct:0});
        try {
            const photo=await toUsableImage(file);
            const image=await createImageBitmap(photo);
            let transparent;
            try {
                const canvas=document.createElement('canvas');
                canvas.width=canvas.height=64;
                const ctx=canvas.getContext('2d');
                ctx.drawImage(image,0,0,64,64);
                transparent=ctx.getImageData(0,0,64,64).data.some((v,i)=>i%4===3&&v<32);
            } finally {image.close()}
            const output=transparent?photo:await removeBg(photo,progress);
            if(slotsRef.current[k]?.file!==original)return;
            if(!await load(sm.cutOf(k),output,{index:k,file:original}))throw Error('Could not load cutout.');
            autoMade.current.delete(k);
            declined.current.delete(k);
        } catch(e){setErr('Could not replace cutout. '+e.message)}
        finally {
            running.current.delete(k);
            setCutJobs(j=>{const n={...j};delete n[k];return n});
        }
    }
    const canAuto = cutNeeded.some(k => slots[k] && !slots[k].demo);
    function autoRemoveAll() { for (const k of cutNeeded) autoRemove(k, true); } // the queue in bgRemoval runs them one by one
    // Templates with cutouts: every photo gets its background removed automatically, no button needed.
    // - waits until saved photos are restored (studio projects) so it never redoes a saved cutout
    // - never overwrites a cutout the user uploaded themselves
    // - a removed photo takes its automatic cutout with it
    // - a failed or deleted cutout is not retried until that photo is replaced
    useEffect(() => {
        if (!restored) return;
        for (const k of cutNeeded) {
            const photo = slots[k], cut = slots[sm.cutOf(k)];
            if (!photo || photo.demo || !photo.file) {
                if (autoMade.current.has(k)) { autoMade.current.delete(k); if (cut && !cut.demo) remove(sm.cutOf(k)); }
                declined.current.delete(k);
                continue;
            }
            if (declined.current.get(k) === photo.file || (autoMade.current.get(k) === photo.file && cut && !cut.demo)) continue;
            if (cut && !cut.demo && !autoMade.current.has(k)) continue; // the user's own cutout
            autoRemove(k);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slots, restored, busyCount, cutNeeded.join()]);
    const cutTotal = cutNeeded.length;
    // popups on opening a template: 1. photos + background removal (cannot be closed), 2. reel + music (can be closed)
    const [gate, setGate] = useState(() => (!admin && !studio && (saved_?.rec?.files?.images ?? []).filter(i => i.slot < base.requiredImages).length < base.requiredImages ? 'photos' : null));
    const cutDone = cutNeeded.filter((k) => { const p = slots[k]; return p?.file && !cutJobs[k] && (declined.current.get(k) === p.file || (autoMade.current.get(k) === p.file && slots[sm.cutOf(k)] && !slots[sm.cutOf(k)].demo)); }).length;
    useEffect(() => { if (gate === 'photos' && base.requiredImages > 0 && slots.slice(0, base.requiredImages).every((p, n) => tpl.imageLayers.some(l => l.swap && l.slot === n) || (p && !p.demo && !tpl.imageLayers.some(l => l.slot === n && l.accept === 'video'))) && cutDone === cutTotal) setGate('reel'); }, [gate, tpl, slots, filled, cutDone, cutTotal, base.requiredImages]);
    const drop = (i) => (e) => { e.preventDefault(); setOver(-1); loadMany([...e.dataTransfer.files], i); };
    // "use these 6 for the other 14": repeat the chosen photos, in order, in every place that is still empty
    const hasVideo = (n) => tpl.imageLayers.some(l => l.swap && l.slot === n);
    const chosen = slots.slice(0, base.requiredImages).filter((s, n) => s && !s.demo && s.file && !hasVideo(n));
    const emptyPlaces = Array.from({ length: base.requiredImages }, (_, n) => n).filter(n => !hasVideo(n) && (!slots[n] || slots[n].demo));
    const fillRest = () => { if (chosen.length) loadInto(emptyPlaces.map((n, k) => [n, chosen[k % chosen.length].file])); };

    // ---- export / project files
    // video cut-out: load the model first, so the change (or the export) shows it straight away
    async function setVideoCutout(on, at = null) { // `at`: a layer index (the clip list in the Image tab); default = the selected clip
        const i = at ?? sel.i;
        try {
            if (on) { setMsg('Loading video background removal…'); await loadVideoCutout(); }
            commit(d => { if (on) d.imageLayers[i].cutVideo = true; else delete d.imageLayers[i].cutVideo; });
            setMsg(on ? 'Video background removed. It works on people.' : null);
        } catch (e) { setErr('Could not load video background removal: ' + e.message); }
    }
    const exporting=useRef(false);
    async function doExport() {
        if(exporting.current || !allowExport(tpl,audioBuf,allBuffers))return;
        exporting.current=true; abort.current=new AbortController(); setProg({total:1,frame:0});
        try { await runExport(); } finally { exporting.current=false;setProg(null); }
    }
    async function runExport() {
        if (tpl.imageLayers.some(l => l.cutVideo)) {
            try { await loadVideoCutout(); } catch (e) { return setErr('Could not load video background removal: ' + e.message); }
        }
        if (busyCount > 0) { setErr('Background removal is still running. Export once the loaders on the cutouts finish.'); return; }
        if(abort.current.signal.aborted)return; setErr(null); setUrl(null); setPlaying(false);
        try {
            const sounds = tracksFor(tpl, audioBuf, allBuffers), mix = sounds.length ? await mixTracks(sounds, tpl.duration) : null;
            const result = await exportMp4(tpl, exportSources, setProg, abort.current.signal, mix, setMsg, Object.fromEntries(Object.entries(videos.files).map(([k, f]) => [k, f.blob])), out);
            setExtension(result.type === 'video/webm' ? 'webm' : 'mp4');
            setUrl(URL.createObjectURL(result)); countSite('video');
        }
        catch (e) { if(e.name!=='AbortError')report('export');setErr(e.name === 'AbortError' ? 'Export cancelled.' : e.message); }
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
            if(admin.mode==='shared'){
                const r=await call('/admin/assignments/'+admin.id,{method:'PUT',body:{body:tpl,revision:admin.revision.current}});
                admin.revision.current=r.revision;
                setMsg('Shared edits saved for admin review. The original is unchanged.'+musicNote);
            }else if (admin.mode === 'live') {
                const r = await call(`/admin/templates/${admin.id}`, { method: 'PUT', body: { body: tpl } });
                resetCatalog(); // this browser forgets its cached copy; visitors pick it up within a few minutes
                const where = ownOnly(getUser()) ? 'Saved as a draft. Go back to My templates and press “Send to review” when it is ready.' : admin.state === 'review' ? 'Saved. It is still in review — approve it on the Admin page to publish.' : 'Saved — the live JSON is updated. Visitors see it within a few minutes.';
                setMsg((r.warnings?.length ? `${where} Warnings: ${r.warnings.join(' ')}` : where) + musicNote);
            } else {
                const accountKey=draftListKey();
                if(!accountKey)throw Error('Sign in to save this draft.');
                const list = JSON.parse(sessionStorage.getItem(accountKey) ?? '[]'), d = list.find(x => x.key === admin.draftKey);
                if (!d) throw new Error('This template is no longer in the admin review list.');
                let origId = tpl.id; try { origId = JSON.parse(d.text).id ?? origId; } catch { /* keep */ }
                d.text = JSON.stringify({ ...tpl, id: origId }, null, 2);
                sessionStorage.setItem(accountKey, JSON.stringify(list));
                setMsg('Saved to your upload list. Go back to the Admin page and upload it from there.' + musicNote);
            }
            setSavedSig(JSON.stringify(tpl));
        } catch (e) { setMsg(e.status === 401 ? 'Admin session expired. Log in again on the admin page (your edits here are still open).' : `Could not save: ${e.message}`); }
        setSaving(false);
    }
    function saveCover() {
        const c = document.createElement('canvas'); c.width = tpl.width; c.height = tpl.height;
        renderFrame(c.getContext('2d'), tpl, Object.assign([...exportSources], { video: videos.frame }), time);
        c.toBlob(b => b && downloadBlob(b, `${tpl.id}-cover.png`), 'image/png');
    }
    async function replaceClip(file) {
        const i = sel?.i, l = tpl.imageLayers[i];
        if (!l) return;
        try {
            if (isVideoFile(file)) {
                if (admin) return setMsg('Videos can’t be saved into a template. Choose a picture.');
                const info = await videos.add(file, uid('video'));
                commit(d => { const c = d.imageLayers[i]; Object.assign(c, { vid: info.src, vidDur: +info.duration.toFixed(3), name: info.name, offset: 0, speed: 1, volume: 1 }); delete c.freeze; c.end = +Math.min(c.end, c.start + info.duration).toFixed(3); });
            } else {
                const [k] = l.vid ? await addExtras([file]) : [l.slot];
                if (k == null) return setMsg('No room for another picture.');
                if (!l.vid) {
                    const photo=sm.photoOf(k);
                    if(!await load(photo,file))throw Error('Could not open that picture.');
                    if(sm.isCut(k))declined.current.delete(photo);
                }
                else commit(d => { const c = d.imageLayers[i]; for (const key of ['vid', 'vidDur', 'name', 'offset', 'speed', 'volume', 'freeze', 'swap', 'cutVideo']) delete c[key]; c.slot = k; });
            }
            setMsg('Replaced.');
        } catch (e) { setMsg(e.message || 'Could not replace that file.'); }
    }
    function captionClip() {
        const vids = tpl.imageLayers.filter(l => l.vid && !l.curve && !l.freeze), sounds = (tpl.audioClips ?? []).filter(c => !c.reverse);
        const picked_ = selOk?.kind === 'image' ? vids.find(l => l === tpl.imageLayers[selOk.i]) : selOk?.kind === 'sound' ? sounds.find(c => c === tpl.audioClips[selOk.i]) : null;
        const c = picked_ ?? vids.find(l => allBuffers[l.vid]) ?? sounds.find(x => String(x.src).startsWith('file') && allBuffers[x.src]);
        const buffer = c && allBuffers[c.vid ?? c.src];
        return buffer ? { buffer, start: c.start, end: c.end, offset: c.offset, speed: c.speed, id: c.id, video: !!c.vid } : null;
    }
    function addSpeech(samples, rate, text) {
        const buf = new AudioBuffer({ length: samples.length, numberOfChannels: 1, sampleRate: rate });
        buf.copyToChannel(samples, 0);
        const src = uid('file'); keep(src, buf); saveAudio(`${base.id}:${src}`, bufferToWav(buf));
        placeSound(src, `Voice: ${text.slice(0, 24)}`, buf.duration, time);
    }
    function grade(n, list) { // colour filter on the selected photos, or all of them
        commit(d => { applyGrade(d, list, GRADES[n][1]); });
    }
    function voiceProps() {
        const c = captionClip(), item = c && (c.video ? tpl.imageLayers : tpl.audioClips).find(x => x.id === c.id);
        const view = (clean) => <SoundPreview item={item} buffers={allBuffers} clean={clean} onPlay={() => setPlaying(false)}/>;
        return item ? { preview: view(false), cleanPreview: view(true) } : {};
    }
    function cleanSound() {
        const c = captionClip(); if (!c) return setMsg('Select a video or sound with audio first.');
        setMsg('Reducing noise…');
        setTimeout(() => { // let the message paint first
            try {
                const out = denoise(c.buffer), src = uid('file'); keep(src, out); saveAudio(`${base.id}:${src}`, bufferToWav(out));
                commit(d => {
                    if (!c.video) { const s = d.audioClips.find(x => x.id === c.id); s.src = src; return; }
                    d.imageLayers.find(x => x.id === c.id).volume = 0;
                    (d.audioClips ??= []).push({ id: uid('sound'), src, name: 'Cleaned voice', start: c.start, end: c.end, offset: c.offset ?? 0, speed: c.speed ?? 1, fileDuration: +out.duration.toFixed(3), volume: 1, fadeIn: 0, fadeOut: 0 });
                });
                setMsg('Noise reduced. Undo if you prefer the original.');
            } catch (e) { setMsg(`Could not reduce noise: ${e.message}`); }
        }, 50);
    }
    const savePreset = (kind, layer) => {
        const name = window.prompt('Preset name?', `My ${KINDS[kind].label.toLowerCase()}`);
        if (name) { setUserPresets([...userPresets, makeUserPreset(name, kind, layer)]); setMsg(`Saved preset “${name}”.`); setTab('presets'); }
    };

    function align(mode) {
        const name = ALIGN.find(a => a[0] === mode)[1], primary = selOk, draft = JSON.parse(JSON.stringify(tpl));
        if (!alignMany(draft, items, mode, primary)) return setMsg(mode === 'beat' ? 'Add beat markers first (Audio tab → Detect beats).' : `“${name}” needs at least two clips it can change.`);
        if (items.some(it => it.kind !== 'audio' && it.kind !== 'sound' && (span(draft, it)?.e ?? 0) > tpl.duration + 0.01)) return setMsg(`“${name}” would push a clip past the end of the video. Shorten the clips first.`);
        commit(d => { alignMany(d, items, mode, primary); });
    }
    // ---- transitions, effects, filters
    const activeCut = cutSel ? cutsOf(tpl).find(c => c.a === cutSel.a && c.b === cutSel.b) ?? null : null;
    function transition(id, pairs) {
        const run = (d) => pairs.filter(([a, b]) => setTransition(d, a, b, id, txDur)).length;
        if (!run(JSON.parse(JSON.stringify(tpl)))) return setMsg('No cut to use. Select a photo, or drag the transition onto a ◇ between two photos.');
        commit(run);
        const c = cutsOf(tpl).find(x => x.a === pairs[0][0] && x.b === pairs[0][1]);
        if (c) loopStretch(Math.max(0, c.t - txDur / 2), txDur); // loops on the main screen until Pause
    }
    const pairsToUse = (all) => (all ? cutsOf(tpl).map(c => [c.a, c.b]) : activeCut ? [[activeCut.a, activeCut.b]] : pairsFor(tpl, items));
    const txNext = () => { const b = pairsToUse(false)[0]?.[1], l = b == null ? null : tpl.imageLayers[b]; return l && !l.vid ? stageSources[l.slot] : undefined; }; // the photo a transition leads into
    const txFrom = () => { const a = pairsToUse(false)[0]?.[0], l = a == null ? null : tpl.imageLayers[a]; return l && !l.vid ? stageSources[l.slot] : undefined; };
    const removeTx = (c) => commit(d => { (c ? [c] : cutsOf(d)).forEach(x => removeTransition(d, x.a, x.b)); });
    /** Starts playing a short stretch around [from, from+len] on a loop, so a new effect can be judged repeatedly. Pause (or touching the timeline) stops it. */
    const loopStretch = (from, len) => { const a = Math.max(0, from - 0.4), b = Math.min(tpl.duration, from + len + 0.5); if (b - a < 0.3) return; loopRef.current = { a, b }; timeRef.current = a; setTime(a); setPlaying(true); setMsg('Looping the preview. Press Pause to stop.'); };
    /** After an animation is picked: plays the selected layer's start (or end) on a loop on the main screen, so the animation is seen straight away. */
    const previewAnim = (where) => {
        const l = selLayer; if (!l || l.end == null) return;
        const len = Math.max(0.5, l.end - l.start), ends = where === 'ends';
        loopStretch(ends ? Math.max(l.start, l.end - 0.6) : l.start, ends ? 0.6 : Math.min(len, 2.5));
    };
    // Preview only on the stage. Never mutate the saved project while browsing.
    const [trial,setTrial]=useState(null);
    function finishTrial(apply=false){
        if(!trial)return;
        loopRef.current=null;setPlaying(false);setMsg(null);setTime(trial.anchor);timeRef.current=trial.anchor;
        if(apply)commit(trial.edit);
        setTrial(null);
    }
    useEffect(()=>{if(trial)finishTrial()},[tab,sheet,layout.left,selOk?.kind,selOk?.i,tpl]);
    const trialBar=trial&&<div className="trial"><b>{trial.name} · {trial.at.toFixed(2)}s</b><button onClick={()=>finishTrial()}>Cancel</button><button onClick={()=>finishTrial(true)}>Apply</button></div>;
    const previewFx=(entry,where='playhead')=>{
        const anchor=trial?.anchor??time;
        const targets=items.filter(it=>it.kind==='image');
        const edit=d=>{placeEffect(d,{...entry.fx},where,anchor,targets)};
        const stage={...tpl,effects:[...(tpl.effects||[])]};
        edit(stage);
        if(stage.effects.length===(tpl.effects?.length||0))return;
        const at=stage.effects[tpl.effects?.length||0].start;
        setTrial({stage,anchor,at,name:entry.name,edit});
        loopStretch(at,Math.min(entry.fx.duration||1,4));
    };
    const previewMotion=m=>{
        const edit=d=>{const l=d.imageLayers[sel.i];if(m.id)applyMotion(l,'image',m,d.width,d.height);else clearMotion(l,'image')};
        const stage={...tpl,imageLayers:structuredClone(tpl.imageLayers)};
        edit(stage);
        const at=m.id.endsWith('-out')?Math.max(selLayer.start,selLayer.end-1):selLayer.start;
        setTrial({stage,anchor:trial?.anchor??time,at,name:m.name,edit});loopStretch(at,Math.min(2.5,selLayer.end-at));
    };
    function onCut(c) {
        const at = clamp(c.t, 0, tpl.duration - 1 / tpl.fps);
        if (mobile) { setSel({ kind: 'image', i: c.a }); setCutSel(c); setPlaying(false); setTime(at); setBig(false); setSheet('tx'); return; } // phone: the + opens the transition picker
        setSel(null); setCutSel(c); setPlaying(false); setTime(at); openTab('fx');
    }
    function onDropFx(p, to) {
        if (p.type === 'photo') addPhoto(p.id, to.time);
        else if (p.type === 'text') addStyledText(p.id, to.time);
        else if (p.type === 'sfx') addSfx(p.id, to.time);
        else if (p.type === 'fx') {
            const entry=EFFECTS.find(e=>e.id===p.id);
            if(entry)commit(d=>{placeEffect(d,{...entry.fx},'playhead',to.time,[])});
        }
        else if (p.type === 'grade') { if (to.clip == null) setMsg('Drop the filter onto a photo clip.'); else grade(p.id, [{ kind: 'image', i: to.clip }]); }
        else if (to.cut) transition(p.id, [[to.cut.a, to.cut.b]]);
        else setMsg('Drop the transition onto a ◇ between two photos.');
    }
    const visualSel = selOk?.kind === 'sound' ? null : selOk; // sounds have nothing to show in the preview or inspector
    const isLayer = !!selOk && selOk.kind !== 'scene' && selOk.kind !== 'audio';
    const selLayer = isLayer ? getLayer(tpl, selOk) : null;
    const previewPhoto = (slots[selLayer?.slot] ?? slots.find(x => x?.bitmap))?.bitmap; // thumbnails for filters and effects use the selected photo, else the first one
    const [fs, setFs] = useState(false); // full-screen preview (works everywhere; also asks the browser for real full screen)
    useBack(mobile && !!sel, () => { setSel(null); setSheet(null); });
    useBack(mobile && !!sheet, () => setSheet(null));
    useBack(fs, () => goFs(false));
    // crop, green screen and cutout show the picture on its own
    const PHONE = { img: 'crop', chroma: 'chroma', cutout: 'cutout', filt: 'filter', bg: 'bg', mask: 'mask' };
    const TABS = { 'Crop and turn': 'crop', 'Green screen': 'chroma', 'Remove background': 'cutout', Background: 'bg', Mask: 'mask' };
    const focusMode = sel?.kind === 'image' && selLayer && !playing && !fs && (PHONE[sheet] ?? (mobile ? (sheet === 'right' ? TABS[dtab] ?? (dtab === 'Filter' ? 'filter' : null) : null) : layout.right ? TABS[dtab] : null));
    useEffect(() => { // on wide screens the library and inspector are panels, not sheets
        if (!mobile && (sheet === 'left' || sheet === 'right')) L({ [sheet]: true });
    }, [sheet, mobile]);
    useEffect(() => { document.documentElement.style.setProperty('--sw', `${layout.sw ?? 340}px`); }, [layout.sw]);
    const focusSrc = ['crop', 'chroma', 'cutout'].includes(focusMode) ? (selLayer.vid ? stageSources.video(selLayer, time) : stageSources[selLayer.slot]) : null;
    useEffect(() => { // keep the playhead on the clip being edited, so Done shows the result
        if (focusMode && (time < selLayer.start || time >= selLayer.end)) setTime(+((selLayer.start + selLayer.end) / 2).toFixed(3));
    }, [focusMode, sel?.i]);
    // filter, background and mask: the real preview, with only the selected clip in it
    const solo = ['filter', 'bg', 'mask'].includes(focusMode) ? { ...tpl, textLayers: [], stickerLayers: [], shapeLayers: [], lineLayers: [], effects: [], cuts: [], imageLayers: tpl.imageLayers.map((l, i) => (i === sel.i ? { ...l, txIn: undefined, txOut: undefined } : { ...l, start: -2, end: -1 })) } : null;
    const keyHolder = selOk && selOk.kind !== 'audio' && selOk.kind !== 'effect' ? (selOk.kind === 'scene' ? tpl.scene : selLayer) : null;
    const trackDef = selOk && selOk.kind !== 'audio' ? tracksOf(selOk.kind).find(t => t.k === trackKey) : null;
    const tools = {
        undo, redo, canUndo, canRedo, split: act.split, copy: act.copy, paste: act.paste, hasClip, dup: act.dup, del: act.del, hide: act.hide, hasLayer: !!selLayer || items.length > 1, canDup: !!selLayer || items.length > 1 || selOk?.kind === 'audio', hidden: !!selLayer?.hidden,
        trim: act.trim, canCut: items.length > 0 || tpl.imageLayers.some(l => canSplit(l, time)),
        canSplit: tpl.imageLayers.some(l => canSplit(l, time)) || items.some(it => it.kind !== 'effect' && (it.kind === 'audio' ? !!tpl.audio && canSplit({ start: tpl.audio.start ?? 0, end: (tpl.audio.start ?? 0) + clipLen(tpl.audio) }, time) : canSplit(getLayer(tpl, it), time))),
        key: {
            enabled: !!trackDef && (selOk.kind === 'scene' || !!selLayer), trackLabel: trackDef?.l ?? '', toggle: act.keyToggle, jump: act.keyJump, del: act.keyDel, delAt: act.keyDelAt,
            here: !!trackDef && !!keyHolder && keyAtTime(keyHolder, selOk.kind, trackKey, time) >= 0, canDelete: !!selKeyOk,
        },
    };
    const hasReel = !!reelOf(base.reel);
    const tabs = [...(hasReel ? [['reel', 'Reference', Clapperboard]] : []), ['media', 'Media', ImageIcon], ['size', 'Size', Ratio], ['text', 'Text', TypeIcon], ['layers', 'Layers', Layers], ['presets', 'Presets', PresetIcon], ['fx', 'Transitions', Shuffle], ['effects', 'Effects', Sparkles], ['audio', 'Audio', Music], ['export', 'Export', ExportIcon]];
    const goFs = (on) => { setFs(on); if (on) { setSheet(null); setPlaying(false); document.documentElement.requestFullscreen?.().catch(() => { }); } else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => { }); };
    useEffect(() => { const h = () => { if (!document.fullscreenElement) setFs(false); }; document.addEventListener('fullscreenchange', h); return () => document.removeEventListener('fullscreenchange', h); }, []);
    const [big, setBig] = useState(false); // big preview: side panels away, short timeline
    const closePanel = (side) => { setSheet(null); if (!mobile) L({ [side]: false }); };
    // Tapping Media / Text / Audio goes straight into editing that track: the item under the playhead, or else the first one.
    const trackItem = (id) => {
        const kind = { media: 'image', text: 'text', audio: 'sound' }[id];
        if (!kind) return null;
        const list = tpl[KINDS[kind].list] ?? [];
        if (sel?.kind === kind && list[sel.i]) return sel;
        const usable = list.map((l, i) => ({ l, i })).filter(({ l }) => !l.hidden && l.editable !== false);
        const found = usable.find(({ l }) => time >= l.start && time < l.end) ?? usable[0];
        return found ? { kind, i: found.i } : id === 'audio' && tpl.audio ? { kind: 'audio' } : null;
    };
    const openTab = (id) => { setTab(id); setBig(false); if (mobile) setSheet('left'); else { setSheet(null); L({ left: true }); } }; // tabs open their sheet; tapping a clip or track on the timeline selects it for editing
    const addMore = () => { setTab(sel.kind === 'text' ? 'text' : sel.kind === 'image' ? 'media' : 'audio'); setSheet('left'); };
    // phone toolbar (InShot style): main tools, or actions for whatever is selected
    const clearOnEmptyTap = (e) => {
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.target.closest(KEEP_SELECTION)) return;
        const { clientX: x, clientY: y } = e;
        const done = (ev) => {
            window.removeEventListener('pointerup', done); window.removeEventListener('pointercancel', done);
            if (ev.type === 'pointerup' && Math.hypot(ev.clientX - x, ev.clientY - y) < 8) { setSel(null); setSheet(null); }
        };
        window.addEventListener('pointerup', done); window.addEventListener('pointercancel', done);
    };
    const tool = (label, Icon, onClick, on) => <button key={label} className={on ? 'on' : ''} onClick={onClick}><Icon size={22}/><span>{label}</span></button>;
    const tabTool = (id, label, Icon) => tool(label, Icon, () => { if (sheet === 'left' && tab === id) setSheet(null); else openTab(id); }, mobile ? sheet === 'left' && tab === id : !sheet && layout.left && tab === id);
    const editTool = (label) => tool(label, SlidersHorizontal, () => setSheet(v => (v === 'right' ? null : 'right')), sheet === 'right');
    // Speed, Freeze and Mask act on the selected clip, or else the clip under the playhead.
    const clipTool = (part) => {
        const item = trackItem('media'), l = item && tpl.imageLayers[item.i];
        if (!l) return setMsg('Add a photo or video first.');
        setPlaying(false); setSel(item);
        if (part !== 'freeze') return setSheet(v => (v === part ? null : part));
        if (!l.vid || l.freeze) return setMsg('This clip is already a still picture. Freeze works on video clips.');
        if (time < l.start + 0.1 || time > l.end - 0.1) return setMsg('Move the playhead inside the video clip, then tap Freeze.');
        commitM(d => { freezeAt(d, item.i, +time.toFixed(3)); });
        setMsg('Added a 2 second freeze frame.');
    };
    const clipTools = () => [['speed', 'Speed', Gauge], ['freeze', 'Freeze', Snowflake], ['mask', 'Mask', Diamond], ['cutout', 'Cutout', Eraser], ['chroma', 'Green screen', Pipette], ['blend', 'Blend', Layers]].map(([part, label, Icon]) => tool(label, Icon, () => clipTool(part), sheet === part));
    const picking = (!!selLayer && sel?.kind !== 'scene') || sel?.kind === 'audio';

    // vertical video sits in its own full-height column on the right; horizontal video sits in the middle
    const tall = tpl.height > tpl.width;
    // saved panel sizes are capped to the current screen, so a layout from a big monitor still fits a tablet
    const fit = (size, min, share) => Math.min(size, Math.max(min, Math.round(share)));
    const lw = fit(layout.lw, 200, screen.w * 0.23), rw = fit(layout.rw, 240, screen.w * 0.27), th = fit(layout.th, 96, screen.h * (layout.th === DEFAULT_LAYOUT.th ? 0.36 : 0.6)); // default height stays short on laptops; a dragged height is respected
    const videoW = fit(layout.vw ?? Math.round(clamp((screen.h - 174) * (tpl.width / tpl.height), 300, Math.max(300, screen.w * 0.4))), 260, screen.w * 0.34);

    if (onTemplatePage) {
        // a "swapped" layer is a template photo layer that now shows the user's video
        const swapped = (n) => tpl.imageLayers.find(l => l.swap && l.slot === n);
        const items = slots.slice(0, base.requiredImages).map((p, n) => {
            const v = swapped(n), accept = tpl.imageLayers.find(l => l.slot === n)?.accept ?? 'either';
            return { filled: !!v || (accept !== 'video' && !!(p && !p.demo)), canPhoto: accept !== 'video', note: accept === 'video' ? 'Video needed' : accept === 'recommend' && !cutNeeded.includes(n) ? 'Video recommended' : '', photo: !v && !!(p && !p.demo), thumb: v ? videos.files[v.vid]?.thumb : p?.url, canVideo: accept !== 'photo' && !cutNeeded.includes(n) };
        });
        const dropVideo = (n) => commit(d => { for (const l of d.imageLayers) if (l.swap && l.slot === n) { delete l.vid; delete l.vidDur; delete l.swap; delete l.volume; delete l.offset; } });
        const onPhoto = async (n, file) => { if (await load(n, file).catch(() => false)) { if (swapped(n)) dropVideo(n); } else setMsg('Could not open that picture. ' + photoAdvice); };
        const onPhotos = async (files) => {
            files = await classifyMedia(files);
            const list = files.filter(isImageFile).slice(0, base.requiredImages);
            list.forEach((_, n) => { if (swapped(n)) dropVideo(n); });
            const failed = await loadInto(list.map((f, n) => [n, f]));
            if (failed) setMsg(`Could not open ${failed} of ${list.length} pictures.`);
        };
        const onVideo = async (n, file) => {
            try {
                setMsg(`Loading “${file.name}”…`);
                const info = await videos.add(file, uid('video'));
                commit(d => { for (const l of d.imageLayers) if (l.slot === n && (!l.vid || l.swap)) Object.assign(l, { vid: info.src, vidDur: +info.duration.toFixed(3), name: info.name, offset: 0, volume: 0, swap: true }); });
                setMsg(null);
            } catch (e) { setMsg(e.message); }
        };
        // several photos and videos at once, starting at the tapped spot; videos take the video spots first
        const onFiles = async (files, from = 0, single = null) => {
            if(!files.length||importing.current)return;
            importing.current=true;
            setPlaying(false);
            showImport({done:0,total:files.length});
            try{
            if(single){await single(from,files[0]);return}
            files = await classifyMedia(files);
            const free = items.map((_, k) => (from + k) % items.length);
            const take = (ok) => { const n = free.find(ok); if (n !== undefined) free.splice(free.indexOf(n), 1); return n; };
            const videoFiles = files.filter(f => !isImageFile(f));
            let skipped = 0;
            const plan = videoFiles.map(f => [(files.length > 1 ? take(n => items[n].note) : undefined) ?? take(n => items[n].canVideo), f, onVideo]);
            for (const f of files.filter(isImageFile)) plan.push([take(n => items[n].canPhoto), f, onPhoto]);
            let done=0;
            for (const [n, f, run] of plan) {
                if (n === undefined) skipped++; else await run(n, f);
                showImport({done:++done,total:plan.length});
            }
            if (skipped) setMsg(`${skipped} file${skipped > 1 ? 's' : ''} had no spot left.`);
            }catch{setMsg('Could not import the selected media. Please try again.')}
            finally{importing.current=false;showImport(null)}
        };
        const closeGate = () => { setGate(null); setTime(0); setPlaying(true); }; // show the finished video
        return <>
        <MediaWait progress={importState||adding} cut={busyCount?cutLabel(Object.values(cutJobs).find(j=>j.phase!=='queued')??Object.values(cutJobs)[0])+' · '+busyCount+' remaining':''}/>
        {gate && base.requiredImages > 0 && <EntryGate step={gate} name={base.name} template={base} adding={adding} onFillRest={fillRest} slots={slots.slice(0, base.requiredImages)} cutTotal={cutTotal} cutDone={cutDone}
            cutLabel={busyCount ? cutLabel(Object.values(cutJobs).find(j => j.phase !== 'queued') ?? Object.values(cutJobs)[0]) : ''}
            reel={base.reel} music={tpl.audio || tpl.audioClips?.length} status={err ?? msg} onImport={(file, track, cut) => importAudio(file, track, cut, true)} onClose={closeGate}
            items={items}
            onPick={(i) => { target.current = i; pick.current?.click(); }}/>}
        <input ref={pick} type="file" hidden multiple accept={`${IMAGE_ACCEPT},${VIDEO_ACCEPT}`} onChange={e => { onFiles([...(e.target.files ?? [])], target.current ?? 0); e.target.value = ''; }}/>
        <TemplatePage commit={commit} setTime={setTime} template={base} adding={adding} onFillRest={fillRest} name={base.name} templateId={base.id} recordId={saved_.rid} recordName={saved_.name}
            onOpen={(rid) => { const p = rid.split(':')[2]; setQuery(p ? { p } : {}); }} onNew={async (name) => {
                const p = Date.now().toString(36);
                await putProject({ id: `${templateRecordId(base.id)}:${p}`, name, templateId: base.id, updated: Date.now(), project: base, files: { images: [] } }).catch(() => { });
                setQuery({ p });
            }} reel={base.reel} items={items} stage={{ tpl, sources: stageSources, time, fontTick: fontTick + videos.tick }}
            playing={playing} setPlaying={setPlaying} onPhoto={(i,file)=>onFiles([file],i,onPhoto)} onPhotos={onFiles}
            onVideo={(i,file)=>onFiles([file],i,onVideo)} onMusic={(file, track, cut) => importAudio(file, track, cut, true)} music={(tpl.audioClips ?? []).find(c => String(c.id).startsWith('music'))?.name ?? tpl.audio?.name}
            ready={restored && items.every(x => x.filled)} busy={busyCount > 0} prog={prog} url={url} fileName={`${tpl.id}-${out.res??Math.min(tpl.width,tpl.height)}p-${out.fps??tpl.fps}fps-${out.quality??"high"}.${extension}`}
            out={out} changeOut={v=>{setOut(v);setUrl(null)}} onExport={doExport} onCancel={() => abort.current?.abort()} onEdit={() => { setPlaying(false); setQuery(q => { q.set('edit', '1'); return q; }); }} status={err ?? msg} saved={saved}/>
        </>;
    }

    return (<>
            <input ref={pick} type="file" hidden multiple accept={IMAGE_ACCEPT} onChange={e => { loadMany([...(e.target.files ?? [])], target.current); e.target.value = ''; }}/>
    <AddingImages adding={adding} floating/>
    <input id="ed-media" type="file" hidden multiple accept={`${IMAGE_ACCEPT},${VIDEO_ACCEPT}`} onChange={e => { const f = [...(e.target.files ?? [])]; if (f.length) addMedia(f); e.target.value = ''; }}/>
    <input id="ed-overlay" type="file" hidden multiple accept={`${IMAGE_ACCEPT},${VIDEO_ACCEPT}`} onChange={e => { const f = [...(e.target.files ?? [])]; if (f.length) addOverlay(f); e.target.value = ''; }}/>
    <input id="ed-replace" type="file" hidden accept={`${IMAGE_ACCEPT},${VIDEO_ACCEPT}`} onChange={e => { if (e.target.files[0]) replaceClip(e.target.files[0]); e.target.value = ''; }}/>
    <input ref={cutPick} type="file" hidden accept={IMAGE_ACCEPT} onChange={e => { if (e.target.files[0]) { replaceCutout(cutTarget.current,e.target.files[0]); } e.target.value = ''; }}/>
    <div onPointerDown={clearOnEmptyTap} className={'ed ' + (tall ? 'tall' : 'wide') + (layout.left ? '' : ' no-left') + (layout.right ? '' : ' no-right') + (big ? ' big' : '')} style={{ '--vw': videoW + 'px', '--lw': (layout.left ? lw : 0) + 'px', '--rw': (layout.right ? rw : 0) + 'px', '--th': (big ? 150 : th) + 'px' }}>
      <aside className={'ed-left' + (layout.left ? '' : ' off') + (sheet === 'left' ? ' sheet' : '') + (!mobile && tab === 'export' && layout.left ? ' pop' : '')}>
        <button className="ed-sheet-x" onClick={() => closePanel('left')} title="Close this panel"><Check size={18}/> Done</button>
        {!mobile && <b className="ed-lib-title">{tabs.find(t => t[0] === tab)?.[1]}</b>}
        <div className="ed-tabs">{tabs.map(([id, n, Icon]) => <button key={id} className={tab === id ? 'on' : ''} onClick={() => (tab === id && !mobile ? L({ left: false }) : setTab(id))}><Icon size={17} aria-hidden="true"/>{n}</button>)}</div>

        {tab === 'reel' && hasReel && <div style={{ display: 'grid', gap: 10 }}>
          <ReelPlayer reel={base.reel}/>
          <p className="ed-hint">Add music you own or have permission to use, or choose a licensed library track.</p>
          <UploadAudio onAdd={importAudio}/>
          <MusicLibrary onPick={importAudio} template={base} limit={3} title="Or use royalty-free music"/>
        </div>}

        {tab === 'media' && <>
          {admin && tpl.imageLayers.some(l => Number.isInteger(l.slot) && !l.vid) && <div className="ed-panel">
            <p className="ed-hint">What users can add in each spot</p>
            {[...new Set(tpl.imageLayers.filter(l => !l.vid).map(l => l.slot).filter(Number.isInteger))].sort((a, b) => a - b).map(slot => <label key={slot} className="ed-hint">Spot {slot + 1}{selLayer?.slot === slot ? ' (selected)' : ''}
              <select className="in" value={tpl.imageLayers.find(l => l.slot === slot).accept ?? 'either'} onChange={e => { const v = e.target.value; commitM(d => { for (const l of d.imageLayers) if (l.slot === slot) l.accept = v; }); }}>
                <option value="either">Photo or video</option><option value="recommend">Video recommended (photo allowed)</option><option value="photo">Photo only</option><option value="video">Video only</option></select></label>)}
          </div>}
          <div className="ed-addtiles">{[['Add photos', ImageIcon, IMAGE_ACCEPT, addMoreImages], ['Add videos', Play, VIDEO_ACCEPT, (f) => addVideos(f, time)]].map(([n, Icon, accept, run]) => <label key={n}><Icon size={22}/>{n}<input type="file" hidden multiple accept={accept} onChange={e => { const f = [...(e.target.files ?? [])]; if (f.length) run(f); e.target.value = ''; }}/></label>)}</div>
          {studio && <>
            <p className="ed-hint"><Link to="/studio">← My projects</Link> · {saved}</p>
            <label className="ed-field">Video length (seconds)<input key={tpl.duration} className="in" type="number" min={Math.ceil(minLength)} step={1} defaultValue={tpl.duration}
              onBlur={e => { const v = Math.max(+e.target.value || tpl.duration, minLength); e.target.value = v; if (v !== tpl.duration) commit(d => { d.duration = v; }); }}
              onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); }}/></label>
          </>}
          <h4>{studio ? `Photos · ${filled}` : `Photos · ${filled}/${base.requiredImages}`}</h4>
          <div className="ed-slots">{slots.slice(0, studio ? Math.min(base.requiredImages, slots.slice(0, base.requiredImages).findLastIndex(Boolean) + 4) : base.requiredImages).map((s, i) => (<div key={i} className={'slot' + (over === i ? ' over' : '')} onClick={() => { target.current = i; pick.current?.click(); }} onDragOver={e => { e.preventDefault(); setOver(i); }} onDragLeave={() => setOver(-1)} onDrop={drop(i)} draggable={!!s} onDragStart={dragItem('photo', i)}>
              {s && <button className="ed-add" title="Add to the timeline at the playhead" aria-label={`Add photo ${i + 1} to the timeline`} onClick={e => { e.stopPropagation(); addPhoto(i, time); }}><Plus size={13}/></button>}
              {cutJobs[i]&&<div className="cut-busy" role="status"><span className="cut-spin"/>{cutLabel(cutJobs[i])}</div>}
              {s ? <><img src={s.url} alt={`Slot ${i + 1}`}/>{s.demo ? <em className="demotag">DEMO</em> : <i onClick={e => { e.stopPropagation(); remove(i); }}><X size={12}/></i>}</> : <Plus size={16}/>}
            </div>))}</div>
          <p className="ed-hint">{studio ? 'Click a box to add photos, then drag a photo onto the timeline or press its + button.' : 'Drag a photo onto the timeline, or press its + button. Demo photos show how the template looks. Click a slot to replace one with yours, or drop several photos on the grid to fill in order.'}</p>
          <h4>Extra images · {extraSlots.length}</h4>
          {!studio && !adding && <FillRest have={chosen.length} missing={emptyPlaces.length} onFill={fillRest}/>}
          <label className="btn ghost sm" style={{ cursor: 'pointer' }}><Plus size={14}/> Add more images<input type="file" hidden multiple accept={IMAGE_ACCEPT} onChange={e => { addMoreImages([...(e.target.files ?? [])]); e.target.value = ''; }}/></label>
          {extraSlots.length > 0 && <div className="ed-slots" style={{ marginTop: 8 }}>{extraSlots.map(i => (<div key={i} className="slot" title={sm.label(i)} draggable onDragStart={dragItem('photo', i)}>
              <button className="ed-add" title="Add to the timeline at the playhead" aria-label={`Add ${sm.label(i)} to the timeline`} onClick={() => addPhoto(i, time)}><Plus size={13}/></button>
              <img src={slots[i].url} alt={sm.label(i)}/>{cutJobs[i] && <div className="cut-busy" role="status" aria-live="polite"><span className="cut-spin"/><b>{cutLabel(cutJobs[i])}</b></div>}
              <i onClick={() => remove(i)}><X size={12}/></i>
            </div>))}</div>}
          <p className="ed-hint">Pick as many pictures as you like. They are extras on top of the template's photos, so they never block export. Up to {EXTRA_MAX}.</p>
          {cutCount > 0 && <>
            <h4>Cutouts (optional)</h4>
            <div className="ed-slots">{Array.from({ length: cutCount }, (_, k) => { const c = slots[cutBase + k]; return (
              <div key={k} className="slot" title={`Cutout ${k + 1}`} onClick={() => { if (cutJobs[k]) return; cutTarget.current = k; cutPick.current?.click(); }} aria-busy={!!cutJobs[k]}>
                {cutJobs[k] && <div className="cut-busy" role="status" aria-live="polite"><span className="cut-spin"/><b>{cutLabel(cutJobs[k])}</b></div>}
                {c ? <><img src={c.url} alt="" style={{ objectFit: 'contain', background: '#555' }}/>{c.demo ? <em className="demotag">DEMO</em> : <i onClick={e => { e.stopPropagation(); declined.current.set(k, slots[k]?.file); autoMade.current.delete(k); remove(cutBase + k); }}><X size={12}/></i>}</> : <span>{base.cutoutLabels?.[k] ?? `P${k + 1}`}</span>}
              </div>); })}</div>
            <p className="ed-hint">Choose a photo to remove its background on this device, or use a transparent PNG. The first cutout downloads the model.</p>
            <button className="btn ghost sm" disabled={busyCount > 0 || !canAuto} onClick={autoRemoveAll}>{busyCount > 0 ? `Removing… (${busyCount} left)` : 'Auto-remove all'}</button></>}
          {base.requiredImages > 0 && <><h4>Add a cutout layer</h4>
            <div className="ed-chips">{Array.from({ length: base.requiredImages }, (_, k) => (!studio || (slots[k] && !slots[k].demo)) && <button key={k} className="cat" onClick={() => addCutout(k)}>Photo {k + 1}</button>)}
              {extraSlots.map(i => <button key={i} className="cat" onClick={() => addCutout(i)}>{sm.label(i)}</button>)}</div>
          </>}
          <h4>Video clips · {videoList.length}</h4>
          <label className="btn ghost sm" style={{ cursor: 'pointer' }}><Plus size={14}/> Add videos<input type="file" hidden multiple accept={VIDEO_ACCEPT} onChange={e => { const f = [...(e.target.files ?? [])]; if (f.length) addVideos(f, time); e.target.value = ''; }}/></label>
          <p className="ed-hint">Pick one or several. They go on the photo track from the playhead, one after another. You can also drag a video file onto the timeline.</p>
          {videoList.length > 0 && <ul className="ed-vlist" style={{ listStyle: 'none', margin: '8px 0', padding: 0, display: 'grid', gap: 6 }}>{videoList.map(({ l, i }) => (<li key={l.id ?? i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 6, borderRadius: 8, border: selOk?.kind === 'image' && selOk.i === i ? '1px solid var(--p)' : '1px solid transparent' }}>
              <button className="cat" style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0, textAlign: 'left' }} onClick={() => { setPlaying(false); setSel({ kind: 'image', i }); }} title="Select this clip">
                {timelineThumbs[l.vid] && <img src={timelineThumbs[l.vid]} alt="" style={{ width: 34, height: 34, objectFit: 'cover', borderRadius: 6 }}/>}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.freeze ? 'Freeze frame · ' : ''}{l.name ?? 'Video'} <small>{fmtTime(l.start)}–{fmtTime(l.end)}</small></span>
              </button>
              <label className="ed-field" style={{ flexDirection: 'row', gap: 6, margin: 0, whiteSpace: 'nowrap' }}><input type="checkbox" checked={!!l.cutVideo} onChange={e => setVideoCutout(e.target.checked, i)}/>Remove background</label>
            </li>))}</ul>}
          {videoClip && <div className="ed-chips">
            <button className="cat" onClick={() => clipSoundAsMusic(videoClip)}>Extract clip audio</button>
            <button className="cat" onClick={() => saveClipSound(videoClip, 'mp3')}>Save audio (MP3)</button>
            <button className="cat" onClick={() => saveClipSound(videoClip, 'wav')}>Save audio (WAV)</button></div>}
          {videoClip && <label className="ed-field">Clip volume<input type="range" min={0} max={4} step={0.05} value={videoClip.volume ?? 1} onChange={e => commit(d => { clipVolume(d.imageLayers[selOk.i],+e.target.value); }, `vol-${selOk.i}`)}/></label>}
          <AdSlot label="Below preview"/>
        </>}

        {tab === 'text' && <>
          <button className="btn sm" style={{ width: '100%', justifyContent: 'center', marginBottom: 12 }} onClick={addText}><Plus size={14}/> Add text at playhead</button>
          <p className="ed-hint">Drag a style onto the timeline, or click to add it at the playhead.</p>
          <div className="ed-fxgrid">{TEXT_STYLES.map(([name], n) => <button key={name} className="ed-fx" draggable onDragStart={dragItem('text', n)} onClick={() => addStyledText(n, time)}><i>T</i><span>{name}</span></button>)}</div>
          <CaptionPanel clip={captionClip()} commit={commit}/>
          <h4>Quick text edit</h4>
          {tpl.textLayers.map((t, i) => !shown[i] ? null : (<div className="ed-field" key={t.id ?? i} style={{ display: 'block' }}>
            <label style={{ display: 'block', marginBottom: 4 }}>Text {i + 1}{t.id ? ` · ${t.id}` : ''}</label>
            <input className="in" style={{ width: '100%' }} value={t.text} onFocus={() => setSel({ kind: 'text', i })} onChange={e => setText(i, { text: base.keepCase ? e.target.value : e.target.value.toUpperCase() })}/>
            <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
              <input type="color" value={colorOf(t)} onChange={e => setText(i, { color: e.target.value })}/>
              <input type="range" min={20} max={500} value={t.size} style={{ flex: 1, accentColor: '#8B5CF6' }} onChange={e => setText(i, { size: +e.target.value })}/>
            </div></div>))}
          <p className="ed-hint">Tip: double-click any text on the preview to type straight onto it. Select a text layer for fonts, outline, 3D, shadow and animation.</p>
        </>}

        {tab === 'size' && <SizePanel project={tpl} original={base} commit={commit}/>}
        {tab === 'layers' && <LayerList thumbs={timelineThumbs} project={tpl} sel={selOk} setSel={setSel} time={time} commit={commitM}/>}
        {tab === 'presets' && <PresetPanel previewFx={previewFx} trialBar={trialBar} cancel={()=>finishTrial()} project={tpl} sel={visualSel} setSel={setSel} time={time} commit={commit} userPresets={userPresets} setUserPresets={setUserPresets} photo={previewPhoto} onPreview={previewAnim}/>}

        {tab === 'effects' && <FxPanel mode="effects" hasClip={sel?.kind === 'image' && !!selLayer} photo={previewPhoto} trialBar={trialBar} cancel={()=>finishTrial()} onEffect={previewFx}/>}
        {tab === 'fx' && <FxPanel cut={activeCut} dur={txDur} setDur={setTxDur} onTransition={(id, all) => transition(id, pairsToUse(all))} onAll={removeTx} onRemove={() => removeTx(activeCut)} onGrade={(n) => grade(n, items)} photo={previewPhoto} nextPhoto={txNext()} layer={sel?.kind === 'image' ? selLayer : undefined} onLook={(look, k, merge) => commit(d => { applyLook(d, items, look, k); }, merge ? 'look-k' : undefined)}/>}

        {tab === 'audio' && <TrackMix key={selOk?.kind+':'+selOk?.i} selected={selOk?.kind==='sound'?selOk.i:sel?.kind==='audio'?-1:undefined} project={tpl} commit={commit} pause={()=>setPlaying(false)}/>}
        {tab === 'audio' && <VoiceTools onSpeech={addSpeech} onDenoise={cleanSound} {...voiceProps()}/>}
        {tab === 'audio' && <AudioPanel project={tpl} buffer={audioBuf} commit={commit} time={time} onImport={importAudio} onRemove={removeAudio} onUnlock={musicToClip} setMsg={setMsg}/>}
        {tab === 'audio' && <SoundPanel clip={selOk?.kind === 'sound' ? tpl.audioClips[selOk.i] : null} onFile={(f,t,cut) => cut ? importAudio(f,t,cut) : importSound(f, time)} onBeats={clipBeats} onSfx={(id) => addSfx(id, time)} dragSfx={(id) => dragItem('sfx', id)} onSet={(k, v) => commit(d => { d.audioClips[selOk.i][k] = v; }, `snd-${k}-${selOk.i}`)} onBeatCut={beatCut} time={time} onReverse={() => commit(d => reverseClip(d.audioClips[selOk.i]))} onSplit={act.split} onDup={act.dup} onDel={act.del} onLoop={(on) => commit(d => { const c = d.audioClips[selOk.i]; if (on) c.loop = true; else { delete c.loop; delete c.loopFrom; c.end = +Math.min(c.end, c.start + (c.fileDuration - (c.offset ?? 0)) / (c.speed ?? 1)).toFixed(3); } })} onSpeed={(v) => commit(d => setClipSpeed(d, selOk.i, v), `snd-speed-${selOk.i}`)} onFill={() => commit(d => { const c = d.audioClips[selOk.i]; c.loop = true; c.end = d.duration; })}/>}

        {tab === 'export' && <>
          <button className="btn ghost sm ed-export-x" onClick={() => setTab('media')}>Close</button>
          {!ready && !prog && <p className="err">To export, first replace all {base.requiredImages} demo photos with your own.</p>}
          <h4>Project · {tpl.width}×{tpl.height} · {tpl.fps}fps</h4>
          {!prog && <ExportOptions project={tpl} value={out} onChange={v=>{setOut(v);setUrl(null)}} onCover={saveCover}/>}
          {!prog && <button className="btn" style={{ width: '100%', justifyContent: 'center' }} disabled={!ready} onClick={doExport}><Download size={16}/> Export video</button>}
          {prog && <><div className="prog"><div style={{ width: `${(prog.frame / prog.total) * 100}%` }}/></div>
            <p className="ed-hint">{prog.frame}/{prog.total} frames · {Math.round((prog.frame / prog.total) * 100)}%{prog.etaSec != null && ` · ~${Math.ceil(prog.etaSec)}s left`}</p>
            <button className="btn ghost sm" onClick={() => abort.current?.abort()}>Cancel</button></>}
          {err && <p className="err">{err}</p>}
          {url && <><video src={url} controls style={{ width: '100%', borderRadius: 10, marginTop: 12 }}/><a className="btn" style={{ marginTop: 10, width: '100%', justifyContent: 'center' }} href={url} download={`${tpl.id}-${out.res??Math.min(tpl.width,tpl.height)}p-${out.fps??tpl.fps}fps-${out.quality??"high"}.${extension}`}>Download {extension === 'webm' ? 'WebM' : 'MP4'}</a><AdSlot label="Export page"/></>}
        </>}
      </aside>

       {admin&&showSong&&<SongDialog body={tpl} onClose={()=>pickSong(false)} onSelect={song=>{
          commit(d=>{setSong(d,song)});setSel(null);pickSong(false);
          setMsg('Soundtrack changed. Save the template to keep it.');
      }}/>}
      {help && <EditorHelp onClose={()=>setHelp(false)}/> }
      <main className={'ed-stage' + (fs ? ' fs' : '')} onPointerDown={e => { if (e.target === e.currentTarget) { setSel(null); setSheet(null); } }}>
        <div className="ed-tools">
          <Link to={admin ? (ownOnly(getUser()) ? '/creator' : '/admin') : studio ? '/studio' : `/editor/${base.id}${saved_?.p ? `?p=${saved_.p}` : ''}`} className="btn sm ghost" title={admin ? 'Back to admin' : 'Back to templates'}><ChevronLeft size={14}/></Link>
          <button className={'btn sm ghost ed-desk' + (layout.left ? ' lit' : '')} onClick={() => L({ left: !layout.left })} title="Show / hide the media panel"><PanelLeft size={14}/></button>
          <button className={'btn sm ghost' + (big ? ' lit' : '')} onClick={() => { setBig(b => !b); setSheet(null); }} title={big ? 'Show the panels again' : 'Bigger video'} aria-label={big ? 'Show the panels again' : 'Bigger video'}>{big ? <SmallIcon size={14}/> : <BigIcon size={14}/>}</button>
          <button className="btn sm ghost" onClick={() => goFs(true)} title="Full screen preview" aria-label="Full screen preview"><Maximize size={14}/></button>
          <b className="ed-name">{base.name ?? tpl.name}</b>
          <span className="grow"/>
          <button className="btn sm ghost" disabled={!canUndo} onClick={undo} title="Undo (Ctrl+Z)" aria-label="Undo"><Undo2 size={14}/></button>
          <button className="btn sm ghost" disabled={!canRedo} onClick={redo} title="Redo (Ctrl+Shift+Z)" aria-label="Redo"><Redo2 size={14}/></button>
 {(tpl.audio || tpl.audioClips?.length > 0 || tpl.imageLayers.some(l => l.vid)) && <button className="btn sm ghost" onClick={() => setMuted(m => !m)} title={muted ? 'Unmute preview' : 'Mute preview (the export still includes the music)'}>{muted ? <VolumeX size={14}/> : <Volume2 size={14}/>}</button>}
          <button className={'btn sm ghost' + (layout.autoKey ? ' lit' : '')} onClick={() => L({ autoKey: !layout.autoKey })} title={layout.autoKey ? 'Auto-key ON: moving, scaling or rotating something that already has keyframes sets a keyframe at the playhead. Click to turn off (the whole animation moves instead).' : 'Auto-key OFF: edits shift the whole animation. Click to set keyframes at the playhead instead.'}><Diamond size={14}/> <span className="ed-desk">Auto-key</span></button>
          <select className="in ed-zoomsel ed-desk" value={layout.zoom} onChange={e => L({ zoom: +e.target.value })} title="Preview size">
            {[[1, 'Fit'], [0.75, '75%'], [0.5, '50%'], [0.35, '35%']].map(([v, n]) => <option key={v} value={v}>{n}</option>)}
          </select>
          <button className={'btn sm ghost'+(layout.safeGuides?' lit':'')} onClick={()=>L({safeGuides:!layout.safeGuides})} title="Social video safe-area guides" aria-label="Social video safe-area guides" aria-pressed={!!layout.safeGuides}><Grid3X3 size={15}/></button>
          <button className="btn sm ghost ed-desk" onClick={()=>setHelp(true)} title="Editor shortcuts and guide" aria-label="Editor shortcuts and guide"><CircleHelp size={15}/></button>
          {edited && <button className="btn sm ghost ed-desk" onClick={() => { if (window.confirm('Discard all your edits and restore the original template?')) { reset(); setSelRaw(null); } }}>Reset</button>}
           {admin&&admin.mode!=='preview'&&<button className="btn sm ghost" aria-label="Template soundtrack" title="Choose or upload a template song" onClick={()=>{setPlaying(false);pickSong(true)}}><Music size={15}/></button>}
          {admin && admin.mode !== 'preview' && <button className={'btn sm' + (dirty ? '' : ' ghost')} disabled={saving || !dirty} onClick={adminSave} title={admin.mode==='shared'?'Save shared version':admin.mode === 'live' ? (admin.state !== 'approved' ? 'Save your alignment/layout changes (stays unpublished)' : 'Update the live template JSON') : 'Write these changes back to the admin review list'}><Upload size={14}/> {saving ? 'Saving…' : dirty ? (admin.mode==='shared'?'Save shared edits':admin.mode === 'live' ? (admin.state !== 'approved' ? 'Save changes' : 'Save & update live') : 'Save to draft') : 'Saved ✓'}</button>}
          {admin?.mode === 'live' && admin.state === 'review' && !ownOnly(getUser()) && <button className="btn sm" disabled={saving || dirty} title={dirty ? 'Save your changes first' : 'Publish this template to visitors'} onClick={async () => { try { const { results } = await call('/admin/status', { method: 'POST', body: { ids: [admin.id], status: 'approved' } }); if (!results[0]?.ok) throw new Error(results[0].errors.join(' ')); resetCatalog(); setMsg('Approved — this template is now available to visitors. Reopen it from Admin to keep editing the live copy.'); } catch (e) { setMsg(`Could not approve: ${e.message}`); } }}>Approve &amp; publish</button>}
          <button className="btn sm ed-export" aria-label="Export" onClick={() => openTab('export')}><Download size={14}/> Export</button>
          <button className={'btn sm ghost ed-desk' + (layout.right ? ' lit' : '')} onClick={() => L({ right: !layout.right })} title="Show / hide the inspector"><PanelRight size={14}/></button>
        </div>
        {admin && <p className="ed-hint" style={{ margin: 0, color: '#f59e0b' }}>Admin mode · {admin.mode==='shared'?'Shared working copy · requires admin approval':admin.mode === 'live' ? (admin.state === 'draft' ? `editing the DRAFT “${admin.id}” (not visible to visitors)` : admin.state === 'review' ? `editing “${admin.id}” — IN REVIEW (not visible to visitors yet)` : `editing the LIVE template “${admin.id}”`) : admin.mode === 'draft' ? 'editing an unsaved draft' : 'preview only (nothing can be saved from here)'}. Demo and added photos are for previewing only and are never saved.</p>}
        {msg && <p className="ed-hint" onClick={() => setMsg(null)} style={{ cursor: 'pointer', margin: 0 }}>{msg}</p>}
        {fs && <div className="ed-fsbar"><button onClick={() => setPlaying(p => !p)} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={22}/> : <Play size={22}/>}</button><span>{time.toFixed(1)}s / {tpl.duration.toFixed(1)}s</span><button onClick={() => goFs(false)} aria-label="Exit full screen"><X size={22}/></button></div>}
        {busyCount>0&&<div role="status" className="em-cut-progress"><span className="cut-spin"/>Removing background · {cutLabel(Object.values(cutJobs).find(j=>j.phase!=='queued')??Object.values(cutJobs)[0])} ({busyCount})</div>}
        {focusSrc ? <ImageFocus mode={focusMode} src={focusSrc} sel={sel} layer={selLayer} commit={commitM} onDone={() => { setSheet(null); setDtab('Filter'); }}/> : <Stage tpl={trial?.stage ?? solo ?? tpl} sources={stageSources} time={solo ? (selLayer.start + selLayer.end) / 2 : time} playing={playing} onPause={() => setPlaying(false)} fontTick={fontTick + videos.tick} sel={fs || (solo && focusMode !== 'mask') ? null : visualSel} setSel={solo ? () => { } : setSel} commit={commit} begin={begin} end={end} zoom={layout.zoom} autoKey={layout.autoKey} safeGuides={layout.safeGuides && !fs && !solo} onEditText={(i, v) => setText(i, { text: base.keepCase ? v : v.toUpperCase() })}/>}
        <ApplyAllButton sel={selOk} project={tpl} commit={commitM}/>
        <QuickBar photo={previewPhoto} project={tpl} sel={visualSel} commit={commitM} onSplit={act.split} onDuplicate={act.dup} onDelete={act.del} onPreview={previewAnim}/>
        {videoClip&&!fs&&<div className="em-video-sound" role="group" aria-label="Selected video audio">
          <button className="btn ghost sm" aria-pressed={videoClip.volume===0} onClick={()=>commit(d=>clipVolume(d.imageLayers[selOk.i],videoClip.volume===0?(videoClip.restoreVolume||1):0))}>{videoClip.volume===0?'Unmute':'Mute'}</button>
          <input aria-label="Selected video volume" type="range" min="0" max="4" step="0.05" value={videoClip.volume??1} onChange={e=>commit(d=>clipVolume(d.imageLayers[selOk.i],+e.target.value),'vol-'+selOk.i)}/>
          <output>{Math.round((videoClip.volume??1)*100)}%</output>
          <button className="btn sm" onClick={()=>clipSoundAsMusic(videoClip)}>Extract audio</button>
        </div>}
        <div className="ed-transport">
          <button className="btn sm ghost" onClick={() => { setTime(0); setPlaying(false); }} aria-label="Go to start" title="Back to start (Home)"><SkipBack size={20}/></button>
          <button className="btn sm" onClick={() => setPlaying(p => !p)} title="Play / pause (Space)" aria-label={playing?"Pause":"Play"} data-play="primary">{playing ? <Pause size={24} fill="currentColor"/> : <Play size={24} fill="currentColor"/>}</button>
          <span className="time">{fmtTime(time)} <small>/ {fmtTime(tpl.duration)}</small></span>
          <input aria-label="Scrub video" type="range" min={0} max={tpl.duration} step={1 / tpl.fps} value={time} onChange={e => { setPlaying(false); setTime(+e.target.value); }}/>
          <button className="btn sm ghost" onClick={() => { setTime(Math.max(0,tpl.duration-1/tpl.fps)); setPlaying(false); }} aria-label="Go to last frame" title="Last frame"><SkipForward size={20}/></button>
        </div>
      </main>

      <Timeline showBar={showBar} onAddKind={(k) => (k === 'image' ? document.getElementById('ed-media')?.click() : k === 'text' ? addText() : k === 'sticker' ? openStickers() : openTab(k === 'effect' ? 'effects' : 'layers'))} onHeight={v => L({ th: v })} onAddText={addText} onAddMusic={() => { setPlaying(false); if (mobile) { setBig(false); setSheet('snd-add'); } else openTab('audio'); }} buffers={allBuffers} onDropFiles={(files, at) => files.forEach(f => (isVideoFile(f) ? addVideo(f, at) : importSound(f, at)))} magnetOn={magnetOn} onMagnet={toggleMagnet} activeCut={activeCut} onCut={onCut} onDropFx={onDropFx} picked={items} selectItems={selectItems} onAlign={align} onRipple={act.ripple} project={tpl} time={time} setTime={(t) => { setPlaying(false); setTime(t); }} sel={selOk} setSel={(v) => { setPlaying(false); setSel(v); }} trackKey={trackKey} setTrackKey={setTrackKey} selKey={selKeyOk} setSelKey={setSelKey} commit={commit} begin={beginM} end={endM} pps={pps} setPps={setPps} thumbs={timelineThumbs} tools={tools} audioBuffer={audioBuf} peaks={peaksArr}/>

      <aside className={'ed-right' + (layout.right ? '' : ' off') + (sheet === 'right' ? ' sheet' : '')}>
        <button className="ed-sheet-x" onClick={() => closePanel('right')} title="Close this panel"><Check size={18}/> Done</button>
        {!mobile && sel?.kind === 'text' && selLayer && <details className="ed-sect" open><summary>Text style</summary><TextSheet sel={sel} layer={selLayer} commit={commitM} onDone={() => { }} onPreview={previewAnim}/></details>}
        {!mobile && sel?.kind === 'image' && selLayer && <>
          <button className="btn ghost sm" onClick={() => document.getElementById('ed-replace')?.click()}><RefreshCw size={14}/> Replace</button>
          <div className="ed-icons">{[['Filter', 'Filter', Blend], ['Crop and turn', 'Crop', Crop], ['Speed and freeze', 'Speed', Gauge], ['Remove background', 'Cutout', Eraser], ['Mask', 'Mask', Diamond], ['Background', 'Background', ImageIcon], ['Transition to next photo', 'Transition', Shuffle], ['Green screen', 'Green screen', Pipette], ['Blend', 'Blend', Layers]].map(([id, label, Icon]) => <button key={id} className={dtab === id ? 'on' : ''} aria-pressed={dtab === id} onClick={() => setDtab(id)}><Icon size={20}/><span>{label}</span></button>)}</div>
          {['Green screen', 'Blend'].includes(dtab) && <div className="ed-panel"><ClipSheet part={dtab === 'Blend' ? 'blend' : 'chroma'} sel={sel} layer={selLayer} commit={commitM}/></div>}
          {dtab === 'Filter' && <div className="ed-panel"><LookPicker photo={previewPhoto} layer={selLayer} onPick={(look, k, merge) => commit(d => { applyLook(d, items, look, k); }, merge ? 'look-k' : undefined)}/></div>}
          {dtab === 'Crop and turn' && <div className="ed-panel">{(() => { const s = selLayer.vid ? null : stageSources[selLayer.slot], sw = s && (s.naturalWidth || s.videoWidth || s.width), sh = s && (s.naturalHeight || s.videoHeight || s.height); return <PhotoSheet sel={sel} layer={selLayer} commit={commitM} size={sw && sh ? { w: sw, h: sh } : null} onDone={() => { }}/>; })()}</div>}
          {dtab === 'Speed and freeze' && <div className="ed-panel"><ClipSheet part="speed" sel={sel} layer={selLayer} commit={commitM} time={time} setMsg={setMsg}/></div>}
          {dtab === 'Remove background' && <div className="ed-panel"><ClipSheet part="cutout" onVideoCutout={setVideoCutout} onAdd={addCutout} layer={selLayer} onCutout={setCutout} sm={sm}/></div>}
          {dtab === 'Mask' && <div className="ed-panel"><ClipSheet part="mask" photo={previewPhoto} sel={sel} layer={selLayer} commit={commitM}/></div>}
          {dtab === 'Background' && <div className="ed-panel"><BackgroundSheet sel={sel} layer={selLayer} commit={commitM} onDone={() => { }}/></div>}
          {dtab === 'Transition to next photo' && <div className="ed-panel">{(() => { const p = pairsFor(tpl, items)[0], cut = p ? cutsOf(tpl).find(c => c.a === p[0] && c.b === p[1]) : null; return <TransitionSheet from={txFrom()} to={txNext()} cut={cut} hasCut={!!cut} dur={txDur} setDur={setTxDur} all={txAll} setAll={setTxAll} onPick={(id, toAll = txAll) => transition(id, pairsToUse(toAll))} onRemove={() => removeTx(txAll ? null : cut)} onDone={() => { }}/>; })()}</div>}
        </>}
        {!mobile && selLayer && ['image', 'text', 'sticker', 'shape', 'line'].includes(selOk.kind) && <OpacitySlider sel={selOk} layer={selLayer} commit={commit}/>}
        <Inspector project={tpl} sel={visualSel} setSel={setSel} time={time} setTime={setTime} commit={commitM} trackKey={trackKey} setTrackKey={setTrackKey} selKey={selKeyOk} setSelKey={setSelKey} slotCount={base.requiredImages + (tpl.cutouts ?? 0)} onSavePreset={savePreset}/>
      </aside>

      {!mobile && layout.left && (!tall || layout.right) && <Splitter axis="x" dir={1} value={lw} min={200} max={480} onChange={v => L({ lw: v })} onReset={() => L({ lw: DEFAULT_LAYOUT.lw })} className="l" style={{ left: 'calc(var(--lw) - 3px)' }}/>}
      {!mobile && !tall && layout.right && <Splitter axis="x" dir={-1} value={rw} min={240} max={560} onChange={v => L({ rw: v })} onReset={() => L({ rw: DEFAULT_LAYOUT.rw })} className="r" style={{ right: 'calc(var(--rw) - 3px)' }}/>}
      {!mobile && tall && !big && <Splitter axis="x" dir={-1} value={videoW} min={260} max={Math.round(screen.w * 0.55)} onChange={v => L({ vw: v })} onReset={() => L({ vw: null })} className="v" style={{ right: 'calc(var(--vw) - 3px)' }}/>}
      <Splitter axis="y" dir={-1} value={th} min={96} max={Math.max(200, screen.h - 260)} onChange={v => L({ th: v })} onReset={() => L({ th: DEFAULT_LAYOUT.th })} className="b" style={{ bottom: 'calc(var(--th) - 3px)' }}/>

      {(sheet === 'filt' || sheet === 'fxs') && <FilterSheet trialBar={trialBar} cancel={()=>finishTrial()} previewFx={previewFx} key={sheet} initial={sheet === 'fxs' ? 'fx' : 'filters'} items={sel?.kind === 'image' ? items : []} layer={sel?.kind === 'image' ? selLayer : undefined} photo={previewPhoto} time={time} commit={commitM} onPreview={(w, d) => { const at = w === 'starts' && selLayer ? selLayer.start : w === 'ends' && selLayer ? selLayer.end - 0.4 : time; setTime(Math.max(0, at - 0.3)); setPlaying(true); if (d) loopStretch(Math.max(0, at - 0.3) + 0.3, Math.min(d, 4)); }} onDone={() => setSheet(null)}/>}
      {sheet === 'img' && sel?.kind === 'image' && selLayer && (() => {
        const s = selLayer.vid ? null : stageSources[selLayer.slot], sw = s && (s.naturalWidth || s.videoWidth || s.width), sh = s && (s.naturalHeight || s.videoHeight || s.height);
        return <PhotoSheet sel={sel} layer={selLayer} commit={commitM} size={sw && sh ? { w: sw, h: sh } : null} onDone={() => setSheet(null)}/>;
      })()}
      {sheet === 'anim' && sel?.kind === 'image' && selLayer && <div className="ed-tsheet"><div className="ts-head"><b style={{ flex: 1 }}>Animate</b><button className="ts-done" onClick={() => setSheet(null)} aria-label="Done">✓</button></div><div className="ts-body">{trialBar}<div className="mt-grid">
        <button className="ts-chip" onClick={()=>previewMotion({id:'',name:'None'})}>None</button>
        {motionsFor('image').map(m=><MotionTile key={m.id} kind="image" motion={m} photo={previewPhoto} name={m.name} on={trial?trial.name===m.name:selLayer.motionId===m.id} onClick={()=>previewMotion(m)}/>)}
      </div></div></div>}
      {sheet === 'bg' && sel?.kind === 'image' && selLayer && <BackgroundSheet sel={sel} layer={selLayer} commit={commitM} onDone={() => setSheet(null)}/>}
      {sheet === 'tx' && sel?.kind === 'image' && (() => {
        const p = pairsFor(tpl, items)[0], cut = p ? cutsOf(tpl).find(c => c.a === p[0] && c.b === p[1]) : null;
        return <TransitionSheet from={txFrom()} to={txNext()} cut={cut} hasCut={!!cut} dur={txDur} setDur={setTxDur} all={txAll} setAll={setTxAll} onPick={(id, toAll = txAll) => transition(id, pairsToUse(toAll))} onRemove={() => removeTx(txAll ? null : cut)} onDone={() => setSheet(null)}/>;
      })()}
      {['speed', 'mask', 'cutout', 'chroma', 'blend'].includes(sheet) && sel?.kind === 'image' && selLayer && <div className="ed-tsheet"><div className="ts-head"><b style={{ flex: 1, textTransform: 'capitalize' }}>{sheet}</b><button className="ts-done" onClick={() => setSheet(null)} aria-label="Done">✓</button></div><div className="ts-body"><ClipSheet photo={previewPhoto} part={sheet} onVideoCutout={setVideoCutout} onAdd={addCutout} onCutout={setCutout} sm={sm} sel={sel} layer={selLayer} commit={commitM} time={time} setMsg={setMsg}/></div></div>}
      {sheet?.startsWith('snd-') && (sheet === 'snd-add' || selOk?.kind === 'sound') && <SoundTools part={sheet.slice(4)} clip={selOk?.kind === 'sound' ? tpl.audioClips[selOk.i] : null}
        onSet={(k, v) => commit(d => { d.audioClips[selOk.i][k] = v; }, `snd-${k}-${selOk.i}`)} onSpeed={(v) => commit(d => setClipSpeed(d, selOk.i, v), `snd-speed-${selOk.i}`)}
        onBeats={clipBeats} onBeatCut={beatCut} onFile={(f,t,cut) => cut ? importAudio(f,t,cut) : importSound(f, time)} onLibrary={importAudio} onSfx={(id) => addSfx(id, time)} onDone={() => setSheet(null)} preview={selOk?.kind === 'sound' && <SoundPreview item={tpl.audioClips[selOk.i]} buffers={allBuffers} onPlay={() => setPlaying(false)}/>} time={time} onReverse={() => commit(d => reverseClip(d.audioClips[selOk.i]))}
        onLoop={(on) => commit(d => { const c = d.audioClips[selOk.i]; if (on) c.loop = true; else { delete c.loop; delete c.loopFrom; c.end = +Math.min(c.end, c.start + (c.fileDuration - (c.offset ?? 0)) / (c.speed ?? 1)).toFixed(3); } })}
        onFill={() => commit(d => { const c = d.audioClips[selOk.i]; c.loop = true; c.end = d.duration; })}/>}
      {sheet === 'stickers' && <StickerSheet onPick={addSticker} onHeart={() => addSticker()} onDone={() => setSheet(null)}/>}
      {sheet === 'canvas' && <CanvasSheet project={tpl} commit={commit} onMore={() => setSheet('right')} onDone={() => setSheet(null)}/>}
      {sheet === 'size' && <div className="ed-tsheet"><div className="ts-head"><b style={{ flex: 1 }}>Video size</b><button className="ts-done" onClick={() => setSheet(null)} aria-label="Done">✓</button></div><div className="ts-body"><SizePanel project={tpl} original={base} commit={commit}/></div></div>}
      {sheet === 'opacity' && selLayer && <div className="ed-tsheet"><div className="ts-head"><b style={{ flex: 1 }}>Opacity</b><button className="ts-done" onClick={() => setSheet(null)} aria-label="Done">✓</button></div><div className="ts-body"><OpacitySlider sel={selOk} layer={selLayer} commit={commit}/></div></div>}
      {cutTrack && <SourceCut clip={cutTrack.clip} buffer={cutTrack.buffer} duration={tpl.duration} onCancel={()=>setCutTrack(null)} onApply={applySourceCut}/>}
      {sheet === 'cap' && <div className="ed-tsheet"><div className="ts-head"><b style={{ flex: 1 }}>Captions</b><button className="ts-done" onClick={() => setSheet(null)} aria-label="Done">✓</button></div><div className="ts-body"><CaptionPanel clip={captionClip()} commit={commit}/></div></div>}
      {sheet === 'ai' && <div className="ed-tsheet"><div className="ts-head"><b style={{ flex: 1 }}>AI voice</b><button className="ts-done" onClick={() => setSheet(null)} aria-label="Done">✓</button></div><div className="ts-body"><VoiceTools onSpeech={addSpeech} onDenoise={cleanSound} {...voiceProps()}/></div></div>}
      {sheet === 'text' && sel?.kind === 'text' && selLayer && <TextSheet sel={sel} layer={selLayer} commit={commitM} onAdd={addText} onDone={() => setSheet(null)} onPreview={previewAnim}/>}
      {!mobile && sheet && sheet !== 'left' && sheet !== 'right' && <Splitter axis="x" dir={1} value={layout.sw ?? 340} min={260} max={560} onChange={v => L({ sw: v })} onReset={() => L({ sw: 340 })} style={{ position: 'fixed', left: 172 + (layout.sw ?? 340), top: 0, bottom: 0, width: 8, zIndex: 47 }}/>}
      {<nav className="ed-dock">{!mobile && <div className="ed-dock-col"><b className="ed-dock-title">Add</b>{tabs.map(([id, n, Icon]) => tabTool(id, n, Icon))}{tool('Overlay', PictureInPicture2, () => document.getElementById('ed-overlay')?.click())}</div>}
        <div className="ed-dock-col"><b className="ed-dock-title">{picking ? 'Edit' : 'Tools'}</b>{picking && sel?.kind === 'sound' ? <>
          {tool('Cut', Scissors, openSourceCut)}
          {tool('Done', Check, () => { setSel(null); setSheet(null); })}
          {tool('Mix', SlidersHorizontal, () => openTab('audio'), tab === 'audio' && (mobile ? sheet === 'left' : layout.left))}
          {SOUND_TOOLS.map(([id, label, Icon]) => tool(label, Icon, () => setSheet(v => (v === `snd-${id}` ? null : `snd-${id}`)), sheet === `snd-${id}`))}
          {tool('Split', Scissors, act.split)}
          {tool('Duplicate', CopyPlus, act.dup)}{tool('Copy', Copy, act.copy)}{hasClip && tool('Paste', ClipboardPaste, act.paste)}
          {tool('Delete', Trash2, () => { act.del(); setSheet(null); })}
          {tool('Add', Plus, () => setSheet('snd-add'))}
          {tool('Clean', AudioWaveform, cleanSound)}
        </> : picking ? <>
          {tool('Done', Check, () => { setSel(null); setSheet(null); })}
          {sel.kind === 'audio' && tool('Cut', Scissors, openSourceCut)}
          {sel.kind !== 'effect' && tool('Split', Scissors, act.split)}
          {tool('Cut left', ChevronLeft, () => act.trim('start'))}
          {tool('Cut right', ChevronRight, () => act.trim('end'))}
          {['image', 'text', 'sticker', 'shape', 'line'].includes(sel.kind) && tool('Opacity', Contrast, () => setSheet(v => (v === 'opacity' ? null : 'opacity')), sheet === 'opacity')}
          {tool('Duplicate', CopyPlus, act.dup)}{tool('Copy', Copy, act.copy)}{hasClip && tool('Paste', ClipboardPaste, act.paste)}
          {tool('Delete', Trash2, () => { act.del(); setSheet(null); })}
          {sel?.kind === 'image' && clipTools()}
          {['text', 'image', 'sound', 'audio'].includes(sel?.kind) && tool('Add', Plus, addMore)}
          {sel?.kind === 'image' && selLayer && tool('Replace', RefreshCw, () => document.getElementById('ed-replace')?.click())}
          {sel?.kind === 'text' ? tool('Edit', TypeIcon, () => setSheet(v => (v === 'text' ? null : 'text')), sheet === 'text') : sel?.kind === 'sound' || sel?.kind === 'audio' ? tool('Edit', SlidersHorizontal, () => { setTab('audio'); setSheet(v => (v === 'left' ? null : 'left')); }, sheet === 'left') : editTool('Edit')}
          {sel.kind === 'image' && selLayer && tool(selLayer.row ? 'Main track' : 'Overlay', selLayer.row ? ArrowDownToLine : PictureInPicture2, toggleOverlay)}
          {sel.kind === 'image' && tool('Animate', Sparkles, () => setSheet(v => (v === 'anim' ? null : 'anim')), sheet === 'anim')}
          {sel.kind === 'image' && tool('Filter', Blend, () => setSheet(v => (v === 'filt' ? null : 'filt')), sheet === 'filt')}
          {sel.kind === 'image' && tool('Crop', Crop, () => setSheet(v => (v === 'img' ? null : 'img')), sheet === 'img')}
          {sel.kind === 'image' && tool('Background', ImageIcon, () => setSheet(v => (v === 'bg' ? null : 'bg')), sheet === 'bg')}
          {sel.kind === 'image' && tool('Transition', Shuffle, () => setSheet(v => (v === 'tx' ? null : 'tx')), sheet === 'tx')}
        </> : !mobile ? <>
          {tool('Filters',Blend,()=>setSheet('filt'),sheet==='filt')}
          {tool('Stickers',Sticker,openStickers,sheet==='stickers')}
          {tool('Sound',Music,()=>setSheet('snd-add'),sheet==='snd-add')}
          {hasClip&&tool('Paste',ClipboardPaste,act.paste)}
          {tool('Captions', Captions, () => setSheet(v => (v === 'cap' ? null : 'cap')), sheet === 'cap')}{tool('AI voice', AudioWaveform, () => setSheet(v => (v === 'ai' ? null : 'ai')), sheet === 'ai')}{tool('Canvas', Maximize, () => setSheet(v => (v === 'canvas' ? null : 'canvas')), sheet === 'canvas')}
        </> : <>
          {tabTool('media', 'Media', ImageIcon)}{hasClip && tool('Paste', ClipboardPaste, act.paste)}{tool('Audio', Music, () => setSheet(v => (v === 'snd-add' ? null : 'snd-add')), sheet === 'snd-add')}{tool('Text', TypeIcon, addText)}{tool('Sticker', Sticker, openStickers, sheet === 'stickers')}{tool('Overlay', PictureInPicture2, () => document.getElementById('ed-overlay')?.click())}{tool('Effects', Sparkles, () => setSheet(v => (v === 'fxs' ? null : 'fxs')), sheet === 'fxs')}{tool('Edit', SlidersHorizontal, () => { const item = trackItem('media'); if (!item) return openTab('media'); setPlaying(false); setSel(item); })}{tool('Split', Scissors, act.split)}{tool('Captions', Captions, () => setSheet(v => (v === 'cap' ? null : 'cap')), sheet === 'cap')}{tool('AI voice', AudioWaveform, () => setSheet(v => (v === 'ai' ? null : 'ai')), sheet === 'ai')}{hasReel && tabTool('reel', 'Reference', Clapperboard)}{tool('Canvas', Maximize, () => { setSel(null); setSheet(v => (v === 'canvas' ? null : 'canvas')); }, sheet === 'canvas')}{tool('Size', Ratio, () => { setSel(null); setSheet(v => (v === 'size' ? null : 'size')); }, sheet === 'size')}{tabTool('presets', 'Presets', Layers)}{tabTool('layers', 'Layers', PanelLeft)}
        </>}{mobile && tool('More', MoreHorizontal, () => setShowBar(v => !v), showBar)}</div></nav>}
    </div></>);
}
