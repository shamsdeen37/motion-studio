import CardMusic from './CardMusic';
import Published from './Published';
import SoundPicker from './SoundPicker';
import {initialTags,setSong} from './soundtrack';
import PrelookDownload from './PrelookDownload';
import '../fonts.js';
import {Storage} from './LibraryStats';
import {rememberAdmin,readAdmin,forgetAdmin} from './adminApi';
import {useLayoutEffect} from 'react';
import useBack from '../hooks/useBack';
import ReelTiming from './ReelTiming';
import { suggest } from '../templates/autoTag';
import { withDefaults } from '../templates/taxonomyData';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Copy, Eye, Pencil, Star, Trash2, Undo2, Upload } from 'lucide-react';
import { labelOf } from '../templates/meta';
import { resetCatalog, setDraftBody } from '../templates/catalog';
import { API, draftListKey, sessionEvent, KEY, UKEY, call, clearSession, getUser, setSession, can, ownOnly } from './adminApi';
import Reports from './Reports';
import Assignments from './Assignments';
import TeamPanel from './TeamPanel';
import MusicAdmin from './MusicAdmin';
import TemplateLibrary from './TemplateLibrary';
import CreatorBoard from './CreatorBoard';
import { Analytics } from './AdminInsights';
import { HomeOrder } from './HomeRows';
import ReelDialog from './ReelDialog';
import { Picker, TagInput, splitTags } from './TaxonomyPicker';
import { idOf, metaFrom, parseLoose, payloadOf, pretty, sigOf, toDrafts, tryParse, uid } from './adminParse';

const OK = '#22c55e', BAD = '#ef4444', WARN = '#f59e0b';
const box = { padding: 16, border: '1px solid rgba(128,128,128,.3)', borderRadius: 12 };
const field = { display: 'grid', gap: 4, fontSize: 13 };

const Opts = ({ list, cur, blank }) => (<>{blank != null && <option value="">{blank}</option>}
  {list.map(x => <option key={x.id} value={x.id}>{typeof x.label === 'string' ? x.label : labelOf(x)}</option>)}
  {cur && !list.some(x => x.id === cur) && <option value={cur}>{cur}</option>}</>);

/** Server-side dry run (same checks as a real save, nothing is written). Returns one result per item, in order. */
const validate = async (items) => (await call('/admin/validate', { method: 'POST', body: { templates: items } })).results;

/** Validates drafts in one request and returns copies with .check filled in. */
async function checkMany(list) {
    const out = list.map(d => ({ ...d, check: payloadOf(d) ? null : { ok: false, errors: ['Not valid JSON.'], sig: sigOf(d) } }));
    const idx = [], items = [];
    out.forEach((d, i) => { const p = payloadOf(d); if (p) { idx.push(i); items.push(p); } });
    if (items.length) (await validate(items)).forEach((r, j) => { out[idx[j]].check = { ...r, sig: sigOf(out[idx[j]]) }; });
    return out;
}

const loadDrafts = () => { try { return JSON.parse((draftListKey() && sessionStorage.getItem(draftListKey())) ?? '[]').map(d => ({ ...d, check: null })); } catch { return []; } };

// every newly imported template gets its own id, so an upload never overwrites an older one
const autoId = (name) => `${String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'template'}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const withAutoId = (item) => { const [o] = tryParse(item.text); if (!o || typeof o !== 'object') return item; const { id: _old, ...rest } = o; return { ...item, text: pretty({ id: autoId(o.name), ...rest }) }; };

// ---------------------------------------------------------------- the editor used for BOTH new drafts and live templates
function TemplateForm({ item, T, onPatch, actions, canFeature = true }) {
    const [obj, parseErr] = useMemo(() => tryParse(item.text), [item.text]);
    const setMeta = (k, v) => onPatch({ meta: { ...item.meta, [k]: v } });
    const edit = (fn) => { const [o] = tryParse(item.text); if (o && typeof o === 'object') { fn(o); onPatch({ text: pretty(o) }); } };
    const c = item.check;
    // the id is generated, so it is kept out of sight: hidden from the JSON box and put back on every edit
    const kept = useRef('');
    const idLine = item.text.match(/\n  "id": "[^"\n]*",/)?.[0];
    if (idLine) kept.current = idLine;
    const catMissing = T && item.meta.category && !T.categories.some(x => x.id === idOf(item.meta.category));
    const texts = Array.isArray(obj?.textLayers) ? obj.textLayers : [];

    const tags = splitTags(item.meta.tags), subs = T?.categories.find(x => x.id === item.meta.category)?.subs ?? [];

    // auto-fill: runs when the words change, and leaves your own choices alone
    const words = [obj?.name, item.meta.hook, ...texts.map(l => l.text)].filter(Boolean);
    const sig = words.join('\n'), auto = useRef(null);
    const fill = (force) => {
        const next = suggest(words, T);
        next.tags=initialTags('',obj,item.meta.hook,T,suggest).split(', ').filter(Boolean);
        const prev = force ? { tags: [] } : auto.current.prev, meta = { ...item.meta };
        const free = (k) => !meta[k] || meta[k] === 'general' || meta[k] === prev[k];
        for (const k of ['category', 'festival']) if (next[k] !== prev[k] && free(k)) meta[k] = next[k] || (k === 'category' ? 'general' : '');
        const kept = splitTags(meta.tags).filter(t => !prev.tags.includes(t) || next.tags.includes(t));
        meta.tags = [...new Set([...kept, ...next.tags.filter(t => !prev.tags.includes(t))])].join(', ');
        auto.current.prev = next;
        if (['category', 'festival', 'tags'].some(k => (meta[k] ?? '') !== (item.meta[k] ?? ''))) onPatch({ meta });
    };
    useEffect(() => {
        if (!obj || !T) return;
        const m = item.meta, first = auto.current?.id !== obj.id;
        if (first) auto.current = { id: obj.id, sig, prev: { tags: [] } };
        else if (auto.current.sig === sig) return;
        auto.current.sig = sig;
        // saved choices are not touched just by opening a template
        if (!first || (!item.status && (!m.category || m.category === 'general') && !m.festival)) fill(false);
    }, [obj?.id, sig, !!T]);

    return (<div className="tf">
        {obj&&<SoundPicker key={obj.id} body={obj} onSelect={song=>edit(d=>setSong(d,song))}/>}
      <div className="tf-col">
        <section className="tf-card"><h4>Details</h4>
        <label style={field}>Name<input className="in" value={obj?.name ?? ''} disabled={!obj} onChange={e => edit(o => { o.name = e.target.value; })}/></label>
        <label style={field}>Card text (hook)<input className="in" value={item.meta.hook ?? ''} onChange={e => setMeta('hook', e.target.value)}/></label>
        <label style={field}>Reel link (optional, leave empty for none)<input className="in" type="url" placeholder="https://www.instagram.com/reel/…" value={obj?.reel?.url ?? (typeof obj?.reel === 'string' ? obj.reel : '')} disabled={!obj}
            onChange={e => edit(o => { const url = e.target.value.trim(); if (url) o.reel = { ...(typeof o.reel === 'object' ? o.reel : {}), url }; else delete o.reel; })}/>
          {obj?.reel && !String(obj.reel.url ?? obj.reel).startsWith('https://') && <span style={{ color: WARN }}>The link must start with https://</span>}</label>
        {obj?.duration > 0 && <ReelTiming key={obj.id || item.id} template={obj} edit={edit}/>}
        <label style={field}>Thumbnail (HTTPS image URL or existing data image)<input className="in" value={item.meta.thumb ?? ''} onChange={e => setMeta('thumb', e.target.value)}/></label>
        </section>
        {obj?.imageLayers?.some(l => Number.isInteger(l.slot)) && <section className="tf-card"><h4>What users can add</h4>
          {[...new Set(obj.imageLayers.map(l => l.slot).filter(Number.isInteger))].sort((a, b) => a - b).map(slot => <label key={slot} className="tf-field">Area {slot + 1}
            <select className="in" value={obj.imageLayers.find(l => l.slot === slot).accept ?? 'either'} onChange={e => edit(o => o.imageLayers.forEach(l => { if (l.slot === slot) l.accept = e.target.value; }))}>
              <option value="either">Photo or video</option><option value="recommend">Video recommended (photo allowed)</option><option value="photo">Photo only</option><option value="video">Video only</option></select></label>)}
        </section>}
      {texts.length > 0 && <details open><summary style={{ cursor: 'pointer', fontSize: 13 }}>Text on the video ({texts.length}) — quick edit</summary>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 8, marginTop: 8 }}>
          {texts.map((l, i) => <label key={i} style={field}><span style={{ color: 'var(--m)' }}>{l.id ?? `text ${i + 1}`} · {l.start}s–{l.end}s</span>
            <input className="in" value={l.text ?? ''} onChange={e => edit(o => { o.textLayers[i].text = e.target.value; })}/></label>)}
        </div></details>}
        <details className="tf-card" open={!!parseErr}><summary style={{ cursor: 'pointer' }}>Advanced: template JSON</summary>
        <label style={field}>Template JSON (everything else — timing, layers, keyframes, effects)
        <textarea className="in" rows={18} spellCheck={false} style={{ fontFamily: 'monospace', fontSize: 12 }} value={item.text.replace(idLine ?? '', '')} onChange={e => onPatch({ text: e.target.value.replace(/^\s*\{/, () => `{${kept.current}`) })}/></label>
        </details>
      </div>
      <div className="tf-col">
        <section className="tf-card"><h4>Where people find it</h4>
        <button type="button" className="tf-chip" disabled={!obj} onClick={() => { auto.current ??= { id: obj.id, sig, prev: { tags: [] } }; fill(true); }}>Auto-fill from text</button>
        <Picker title="Category" list={T?.categories ?? []} value={item.meta.category} onPick={v => setMeta('category', v)}/>
        {subs.length > 0 && <div className="tf-field"><span>Sub-categories</span><div>{subs.map(x => { const t = x.toLowerCase(), on = tags.includes(t);
            return <button type="button" key={x} className="tf-chip" aria-pressed={on} onClick={() => setMeta('tags', (on ? tags.filter(y => y !== t) : [...tags, t]).join(', '))}>{x}</button>; })}</div></div>}
        {catMissing && <p style={{ margin: 0, fontSize: 13, color: WARN }}>⚠ Category “{item.meta.category}” has no filter chip yet, so visitors can’t filter by it. Pick an existing one, or add it under “Categories, festivals &amp; languages” below.</p>}
        <Picker title="Festival or day" none list={T?.festivals ?? []} value={item.meta.festival} onPick={v => setMeta('festival', v)}/>
        <TagInput value={item.meta.tags} suggestions={T?.tags ?? []} onChange={v => setMeta('tags', v)}/>
        <label style={field}>Language<select className="in" value={item.meta.lang ?? 'en'} onChange={e => setMeta('lang', e.target.value)}><Opts list={T?.languages ?? []} cur={item.meta.lang}/></select></label>
        {canFeature && <label style={{ ...field, alignContent: 'end' }}><span><input type="checkbox" checked={!!item.meta.featured} onChange={e => setMeta('featured', e.target.checked)}/> Featured (shown first)</span></label>}
        </section>
        <section className="tf-card"><div aria-live="polite" style={{ fontSize: 13 }}>
        {parseErr ? <span style={{ color: BAD }}>✗ Not valid JSON: {parseErr}</span>
          : !c ? <span style={{ color: 'var(--m)' }}>Checking…</span>
          : c.ok ? <span style={{ color: OK }}>✓ Passes all checks</span>
          : <div style={{ color: BAD }}>✗ Fix before uploading:<ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{c.errors.map((e, i) => <li key={i}>{e}</li>)}</ul></div>}
        {!parseErr && c?.ok && c.warnings?.length > 0 && <ul style={{ margin: '4px 0 0', paddingLeft: 18, color: WARN }}>{c.warnings.map((w, i) => <li key={i}>⚠ {w}</li>)}</ul>}
      </div></section>
      </div>
      <div className="tf-bar">
        {actions}
        <button className="btn ghost sm" disabled={!obj} onClick={() => onPatch({ text: pretty(obj) })}>Format JSON</button>
      </div>
    </div>);
}

/** Any logged-in user (admin or creator) can change their own password. */
function ChangePassword({ onClose }) {
    const [cur, setCur] = useState(''), [nx, setNx] = useState(''), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false);
    const submit = async (e) => {
        e.preventDefault(); setBusy(true); setMsg(null);
        try { await call('/admin/password', { method: 'POST', body: { current: cur, next: nx } }); setCur(''); setNx(''); setMsg({ ok: true, text: 'Password changed. Sign in again to continue.' }); }
        catch (err) { setMsg({ ok: false, text: err.message }); } finally { setBusy(false); }
    };
    return (<form onSubmit={submit} style={{ ...box, display: 'grid', gap: 8, maxWidth: 360, margin: '8px 0 16px' }}>
      <b>Change my password</b>
      <input className="in" type="password" autoComplete="current-password" placeholder="Current password" value={cur} onChange={e => setCur(e.target.value)}/>
      <input className="in" type="password" autoComplete="new-password" required minLength={12} maxLength={200} placeholder="New password (12–200 characters)" value={nx} onChange={e => setNx(e.target.value)}/>
      {msg && <span style={{ fontSize: 13, color: msg.ok ? OK : BAD }}>{msg.text}</span>}
      <div style={{ display: 'flex', gap: 8 }}><button className="btn sm" disabled={busy || !cur || nx.length < 12 || nx.length > 200}>Save password</button><button type="button" className="btn ghost sm" onClick={onClose}>Close</button></div>
    </form>);
}

// ---------------------------------------------------------------- page
export default function Admin() {
    const [epoch,change]=useState(0);
    useLayoutEffect(()=>{
      const reset=()=>change(n=>n+1);
      window.addEventListener(sessionEvent,reset);
      return ()=>window.removeEventListener(sessionEvent,reset);
    },[]);
    return <AdminSession key={epoch}/>;
}
function AdminSession() {
    const [musicTarget,showMusic]=useState(null);
    const [prelook,setPrelook] = useState(null);
    const [draftKeyForAccount]=useState(draftListKey);
    const nav = useNavigate();
    const [resume]=useState(readAdmin);
    const library=useRef(resume?.library), latest=useRef(null);
    const restoreY=useRef(resume?.y??0);
    const [authed, setAuthed] = useState(() => !!sessionStorage.getItem(KEY));
    const [user, setUser] = useState(getUser), [uname, setUname] = useState(''), [showPw, setShowPw] = useState(false);
    const [pw, setPw] = useState(''), [data, setData] = useState(resume?.data??null), [q, setQ] = useState(''), [busy, setBusy] = useState(false);
    const [note, setNoteState] = useState(null), [paste, setPaste] = useState(''), [tax, setTax] = useState(null);
    const [drafts, setDrafts] = useState(loadDrafts), [live, setLive] = useState(resume?.live??null), [cur, setCur] = useState(resume?.cur??null);
    const [results, setResults] = useState(null), [importErrs, setImportErrs] = useState([]);
    const edRef = useRef(null);
    const [stat, setStat] = useState(resume?.stat??'');
    const [reelAsk, setReelAsk] = useState(null), [creator, setCreator] = useState(resume?.creator??'');
    const [tab, setTab] = useState(() => resume?.tab??(loadDrafts().length ? 'add' : 'library'));
    const [scratch, setScratch] = useState({ name: '', format: 'vertical', duration: 8, photos: 3 });
    const isCreator = ownOnly(user);
    const here = useLocation().pathname.startsWith('/creator') ? '/creator' : '/admin'; // creators work at /creator, admins at /admin
    useEffect(() => { if (user && isCreator !== (here === '/creator')) nav(isCreator ? '/creator' : '/admin', { replace: true }); }, [user, isCreator, here]);
    const setNote = (text, bad = false) => setNoteState(text ? { text, bad } : null);

    const guard = useCallback(async (fn) => {
        setBusy(true); setNoteState(null);
        try { return await fn(); } catch (e) { if (e.status === 401) setAuthed(false); setNoteState({ text: e.message, bad: true }); } finally { setBusy(false); }
    }, []);
    const load = useCallback(async () => setData(await call('/admin/templates')), []);
    const wrote = async () => { resetCatalog(); await load(); }; // after any change: drop this browser's cache + reload the table
    useLayoutEffect(()=>{
        latest.current=authed?{data,user,live,cur,stat,creator,tab,priorY:priorY.current}:null;
    });
    useLayoutEffect(()=>{
        forgetAdmin();
        if(resume)window.scrollTo({top:restoreY.current,behavior:'instant'});
        const track=()=>{restoreY.current=window.scrollY};
        window.addEventListener('scroll',track,{passive:true});
        return ()=>{
            window.removeEventListener('scroll',track);
            if(latest.current && location.pathname.startsWith('/editor/'))
                rememberAdmin({...latest.current,library:library.current,y:restoreY.current});
        };
    },[]);
    const firstVisit=useRef(resume);
    useEffect(()=>{
        if(!authed){
            library.current=null;
            setData(null);setCur(null);setLive(null);setCreator('');setStat('');
            return;
        }
        let active=true;
        const old=firstVisit.current;firstVisit.current=null;
        if(!old?.data || old.changed)guard(load);
        // Check access even when a clean Back reuses the loaded list.
        call('/admin/me').then(({user:next})=>{
            if(!active)return;
            if(old && (old.user?.id!==next.id || old.user?.role!==next.role ||
                JSON.stringify(old.user?.permissions)!==JSON.stringify(next.permissions))){
                library.current=null;setData(null);setLive(null);setCur(null);setTab('library');guard(load);
            }
            setUser(next);
            try{sessionStorage.setItem(UKEY,JSON.stringify(next))}catch{}
        }).catch(e=>{if(active){if(e.status===401)setAuthed(false);else setNote('Could not verify your session. Check your connection.',true)}});
        return ()=>{active=false};
    },[authed,guard,load]);
    const priorY=useRef(resume?.priorY??0);
    const closeDetails=()=>{setCur(null);requestAnimationFrame(()=>window.scrollTo({top:priorY.current,behavior:'instant'}))};
    useBack(!!cur,closeDetails);
    // drafts survive a refresh and the trip to the editor preview (sessionStorage = this tab only)
    useEffect(() => { try { if(draftKeyForAccount && draftKeyForAccount===draftListKey())sessionStorage.setItem(draftKeyForAccount, JSON.stringify(drafts.map(({ check, ...d }) => d))); } catch { /* ignore */ } }, [drafts,draftKeyForAccount]);
    useEffect(() => { if (authed && drafts.some(d => !d.check)) guard(async () => setDrafts(await checkMany(drafts))); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [authed]);

    // what is open in the editor panel, and how to change it
    const item = cur?.kind === 'draft' ? drafts.find(d => d.key === cur.key) : cur?.kind === 'live' && live?.id === cur.id ? live : null;
    const patchItem = useCallback((kind, id, p) => {
        if (kind === 'draft') setDrafts(ds => ds.map(d => (d.key === id ? { ...d, ...p } : d)));
        else setLive(l => (l && l.id === id ? { ...l, ...p } : l));
    }, []);
    const curId = cur?.kind === 'draft' ? cur.key : cur?.id;

    // live validation while typing (debounced; the check is a pure CPU call on the server — no database)
    useEffect(() => {
        if (!item || !authed) return;
        const sig = sigOf(item);
        if (item.check?.sig === sig) return;
        const kind = cur.kind, id = curId;
        const h = setTimeout(async () => {
            const p = payloadOf(item);
            if (!p) return patchItem(kind, id, { check: { ok: false, errors: ['Not valid JSON.'], sig } });
            try { const [r] = await validate([p]); patchItem(kind, id, { check: { ...r, sig } }); }
            catch (e) { if (e.status === 401) setAuthed(false); else patchItem(kind, id, { check: { ok: false, errors: [e.message], sig } }); }
        }, 600);
        return () => clearTimeout(h);
    }, [item?.text, item?.meta, curId]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!API) return <div className="wrap sec"><h2>Admin</h2><p className="err">Set VITE_TEMPLATE_API (e.g. https://api.editminute.com/api) and rebuild.</p></div>;

    const login = (e) => { e.preventDefault(); guard(async () => { const r = await call('/admin/login', { method: 'POST', body: { username: uname, password: pw } }); setSession(r); setUser(r.user); setPw(''); setAuthed(true); }); };
    const logout = () => { setTab("library"); clearSession(); setUser(null); setAuthed(false); setData(null); setShowPw(false); };
    const focusEditor = () => setTimeout(() => edRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);

    // ---- 1. bring JSON in (files or pasted AI output) -> drafts you can review and edit
    const addTexts = (texts) => guard(async () => {
        const fresh = [], errs = [];
        for (const [name, t] of texts) {
            try { const { drafts: ds, skipped } = toDrafts(parseLoose(t), name); fresh.push(...ds.map(withAutoId).map(d=>({...d,meta:{...d.meta,tags:initialTags(d.meta.tags,tryParse(d.text)[0],d.meta.hook,T,suggest)}}))); if (skipped) errs.push(`${name}: skipped ${skipped} item(s) that are not template objects.`); }
            catch (e) { errs.push(`${name}: not valid JSON (${e.message})`); }
        }
        const checked = fresh.length ? await checkMany(fresh) : [];
        setDrafts(p => [...p, ...checked]); setImportErrs(errs); setResults(null); setPaste('');
        if (checked.length === 1) { setCur({ kind: 'draft', key: checked[0].key }); focusEditor(); }
    });
    const onFiles = async (e) => { const files = [...e.target.files]; e.target.value = ''; if (files.length) addTexts(await Promise.all(files.map(async f => [f.name, await f.text()]))); };

    // ---- 2. upload the drafts that pass (in small batches so a big import never hits the request size limit)
    const uploadAll = () => guard(async () => {
        const send = drafts.filter(d => d.check?.ok), all = [];
        for (let i = 0; i < send.length; i += 15) {
            const r = await call('/admin/templates', { method: 'POST', body: { templates: send.slice(i, i + 15).map(payloadOf) } });
            all.push(...r.results);
        }
        const done = new Set(all.filter(x => x.ok).map(x => x.id));
        setResults(all); setDrafts(ds => ds.filter(d => !(d.check?.ok && done.has(d.check.id))));
        await wrote();
        if (done.size) setNote(`${done.size} template${done.size > 1 ? 's' : ''} sent to the review queue below. Visitors can’t see them until you approve.`);
    });

    // ---- 2b. approve (publish to visitors) / send back to review
    const sendBack = (id) => {
        const note = window.prompt('What should the creator fix?');
        if (note === null) return;
        guard(async () => { await call('/admin/status', { method: 'POST', body: { ids: [id], status: 'draft', note } }); await wrote(); setNote('Sent back to drafts.'); });
    };
    const setStatus = (ids, status) => guard(async () => {
        const rs = [];
        for (let i = 0; i < ids.length; i += 200) rs.push(...(await call('/admin/status', { method: 'POST', body: { ids: ids.slice(i, i + 200), status } })).results); // the server takes 200 ids at a time
        const bad = rs.filter(r => !r.ok);
        await wrote();
        if (live && ids.includes(live.id) && !bad.some(b => b.id === live.id)) setLive(l => (l ? { ...l, status } : l));
        if (bad.length) setNote(`Not changed: ${bad.map(b => `${b.id} (${b.errors.join(' ')})`).join('; ')}`, true);
        else setNote(status === 'approved' ? `Approved — ${ids.length > 1 ? `${ids.length} templates are` : 'the template is'} now available to visitors (within a few minutes).` : status === 'draft' ? 'Moved back to drafts — you can keep editing.' : isCreator ? 'Sent to review. An admin will look at it.' : 'Sent back to review — hidden from visitors.');
    });
    const approve = (ids) => setStatus(ids, 'approved');
    const submit = ([id]) => guard(async () => { const t = await call(`/admin/templates/${id}`); setReelAsk({ id, body: t.body }); });
    const sendWithReel = (url) => {
        const { id, body: { reel, noReel, ...body } } = reelAsk;
        setReelAsk(null);
        guard(async () => {
            await call(`/admin/templates/${id}`, { method: 'PUT', body: { body: { ...body, ...(url ? { reel: { ...(typeof reel === 'object' ? reel : {}), url } } : { noReel: true }) } } });
            setCur(null); await setStatus([id], 'review');
        });
    };
    const withdraw = (ids) => setStatus(ids, 'draft');    // creator: take it back to keep editing
    const newFromScratch = () => guard(async () => {
        const p = new URLSearchParams({ name: scratch.name.trim() || 'New template', format: scratch.format, duration: String(scratch.duration), photos: String(scratch.photos) });
        const r = await call(`/admin/blank?${p}`);
        const [d] = await checkMany([withAutoId({ key: uid(), source: 'from scratch', meta: {...metaFrom({},r.body),tags:initialTags('',r.body,'',T,suggest)}, text: pretty(r.body), check: null })]);
        setDrafts(ds => [...ds, d]); setCur({ kind: 'draft', key: d.key }); setResults(null); focusEditor();
    });
    const unpublish = (id) => { if (confirm(`Hide "${id}" from visitors and move it back to review?`)) setStatus([id], 'review'); };

    const unpublishAll = () => {
        const ids = (data?.items ?? []).filter(t => t.status === 'approved').map(t => t.id);
        if (confirm(`Hide all ${ids.length} live templates from visitors and move them back to review?`)) setStatus(ids, 'review');
    };

    // ---- 3. edit templates that are already live
    const openLive = (id) => guard(async () => {
        setTab('library');
        if(!cur)priorY.current=window.scrollY;
        const t = await call(`/admin/templates/${id}`);
        setLive({ id, v:t.v, status: t.status, meta: metaFrom(t.meta, t.body), text: pretty({ ...t.body, id }), check: null }); setCur({ kind: 'live', id }); focusEditor();
    });
    const saveLive = () => guard(async () => {
        const [body, err] = tryParse(live.text); if (err) throw new Error('Template JSON is not valid JSON.');
        const r = await call(`/admin/templates/${live.id}`, { method: 'PUT', body: { meta: live.meta, body, expectedVersion:live.v } });
        const updated=await call('/admin/templates/'+live.id);
        await wrote(); if (r.status) setLive(l => (l?.id===live.id ? { ...l, v:updated.v,status: r.status } : l)); const tail = isCreator ? ' It is saved as a draft — press “Send to review” when it is ready.' : live.status === 'review' ? ' It is still in review — visitors can’t see it until you approve it.' : ' Visitors see it within a few minutes.';
        setNote(r.warnings?.length ? `Saved with warnings: ${r.warnings.join(' ')}${tail}` : `Saved.${tail}`);
    });
    const copyAsDraft = (id) => guard(async () => {
        const t = await call(`/admin/templates/${id}`);
        const body = { ...t.body, id: `${id}_copy`.slice(0, 80), name: `${t.body.name ?? id} (copy)` };
        const [d] = await checkMany([withAutoId({ key: uid(), source: `copy of ${t.body.name ?? 'template'}`, meta: { ...metaFrom(t.meta, body), featured: false }, text: pretty(body), check: null })]);
        setDrafts(p => [...p, d]); setTab('add'); setCur({ kind: 'draft', key: d.key }); focusEditor();
    });
    const toggleFeatured = (t) => guard(async () => { await call(`/admin/templates/${t.id}`, { method: 'PUT', body: { meta: { featured: !t.featured } } }); await wrote(); });
    const remove = (id) => { if (!confirm('Delete this template permanently?')) return; guard(async () => { await call(`/admin/templates/${id}`, { method: 'DELETE' }); if (cur?.id === id) setCur(null); await wrote(); }); };
    const dropDraft = (key) => { setDrafts(ds => ds.filter(d => d.key !== key)); if (cur?.key === key) setCur(null); };

    // ---- preview any (even unsaved) template in the real editor; the browser Back button returns here with drafts intact
    const preview = (it, draftKey) => {
        const [b, err] = tryParse(it.text);
        if (err || !b || typeof b !== 'object') return setNote(`Fix the JSON first: ${err ?? 'not an object'}`, true);
        const id = `draft-${idOf(b.id ?? b.name) || 'preview'}`;
        setDraftBody(id, { ...b, id }); nav(`/editor/${id}?admin=1${draftKey ? `&draft=${draftKey}` : ''}`);
    };

    const saveTax = () => guard(async () => {
        const [taxonomy, err] = tryParse(tax); if (err) throw new Error('Taxonomy is not valid JSON.');
        await call('/admin/taxonomy', { method: 'PUT', body: { taxonomy } }); await wrote(); setNote('Taxonomy saved.');
    });

    if (!authed) return (<div className="wrap sec" style={{ maxWidth: 420 }}><h2>Sign in</h2>
      <form onSubmit={login} style={{ display: 'grid', gap: 10 }}>
        <input className="in" autoComplete="username" autoCapitalize="none" placeholder="Username" value={uname} onChange={e => setUname(e.target.value)} autoFocus/>
        <input className="in" type="password" autoComplete="current-password" placeholder="Password" value={pw} onChange={e => setPw(e.target.value)}/>
        <button className="btn" disabled={busy || !uname.trim() || !pw}>Log in</button>{note && <p className="err">{note.text}</p>}
      </form><p style={{ color: 'var(--m)', fontSize: 13 }}>The server may need up to a minute to wake up after being idle.</p></div>);

    const T = withDefaults(data?.taxonomy), byId = new Map((data?.items ?? []).map(t => [t.id, t]));
    const reviewIds = (data?.items ?? []).filter(t => t.status === 'review').map(t => t.id);
    const saveDraftSong=async(draft,body)=>{
        const [checked]=await checkMany([{...draft,text:pretty(body)}]);
        if(!checked.check?.ok)throw Error(checked.check?.errors?.join(' ')||'Check the draft and try again.');
        setDrafts(all=>all.map(d=>d.key===draft.key?checked:d));
        setNote('Music saved to the local draft. Upload when ready.');
    };
    const saveCardSong=async id=>{
        if(cur?.kind==='live'&&cur.id===id){setLive(null);setCur(null)}
        await wrote();
        setNote('Template music saved. Review status unchanged.');
    };
    const cardSong=t=>{
        if(cur?.kind==='live'&&cur.id===t.id){
            setNote('Details are open. Use Template music there, or close Details first.',true);
            focusEditor();return;
        }
        showMusic(t);
    };
    const actions = (t) => {
        const download = <>
          {t.status!=='approved'&&<button type="button" className="btn sm em-card-action" disabled={busy} onClick={()=>setPrelook(t)}>Preview</button>}
          {(!isCreator||t.status==='draft')&&<button type="button" className="btn sm em-card-action" disabled={busy} onClick={()=>cardSong(t)}>♫ Music</button>}
          <button className="btn sm" disabled={busy} onClick={()=>setPrelook(t)}>Download video</button></>;
        const edit = <><Link className="btn sm" to={`/editor/${t.id}?admin=1`}><Eye size={13}/> Visual edit</Link><button className="btn ghost sm" onClick={() => openLive(t.id)}><Pencil size={13}/> Details & music</button></>;
        const copy = <button className="btn ghost sm" title="Copy as a new draft" aria-label="Copy as a new draft" onClick={() => copyAsDraft(t.id)}><Copy size={13}/></button>;
        const del = <button className="btn ghost sm" title="Delete" aria-label="Delete" onClick={() => remove(t.id)}><Trash2 size={13}/></button>;
        const chart = <button className="btn ghost sm" onClick={() => { setStat(t.id); setTab('analytics'); }}>Analytics</button>;
        // creators: edit only drafts; in review they can pull it back; live is read-only
        if (isCreator) {
            if (t.status === 'approved') return <><Link className="btn ghost sm" to={`/editor/${t.id}`}>View</Link>{download}{chart}{copy}</>;
            if (t.status === 'review') return <><button className="btn sm" disabled={busy} onClick={() => withdraw([t.id])}><Undo2 size={13}/> Pull back to edit</button>{download}{chart}</>;
            return <>{download}{edit}<button className="btn sm" disabled={busy} onClick={() => submit([t.id])}><CheckCircle2 size={13}/> Send to review</button>{chart}{del}</>;
        }
        return <>
            {t.status === 'review' && <><button className="btn sm" disabled={busy} onClick={() => approve([t.id])}><CheckCircle2 size={13}/> Approve</button><button className="btn ghost sm" disabled={busy} onClick={() => sendBack(t.id)}><Undo2 size={13}/> Send back</button></>}
            {download}{edit}
            {t.status === 'approved' && <><Link className="btn ghost sm" to={`/editor/${t.id}`}>View</Link><button className="btn ghost sm" onClick={() => unpublish(t.id)}><Undo2 size={13}/> Unpublish</button></>}
            <button className="btn ghost sm" title="Featured" aria-label="Featured" aria-pressed={!!t.featured} onClick={() => toggleFeatured(t)}><Star size={13} fill={t.featured ? 'currentColor' : 'none'}/></button>{chart}{copy}{del}
        </>;
    };
    const tabs = [['library', isCreator ? 'My templates' : 'Templates'], ['published','Published'], ...(isCreator ? [['analytics', 'Analytics']] : []), ['add', drafts.length ? `Add new (${drafts.length})` : 'Add new'], ...(!isCreator ? [['analytics', 'Analytics'], ['creators', 'Creators']] : []), ...(!isCreator && can(user, 'categories') ? [['home', 'Home page']] : []),
        ...(['admin','creator'].includes(user?.role)?[['assignments','Assignments']]:[]), ...(user?.role === 'admin' ? [['team', 'Team'],['reports','Reports']] : []), ...(can(user, 'music') ? [['music', 'Music']] : []), ...(can(user, 'categories') ? [['filters', 'Categories']] : [])];
    const idCount = drafts.reduce((m, d) => (d.check?.ok ? (m[d.check.id] = (m[d.check.id] ?? 0) + 1, m) : m), {});
    const okCount = drafts.filter(d => d.check?.ok).length;

    return (<div className="wrap sec adm">
      {musicTarget&&<CardMusic target={musicTarget} close={()=>showMusic(null)} onDraft={saveDraftSong} onSaved={saveCardSong}/>}
      {prelook && <PrelookDownload item={prelook} onClose={()=>setPrelook(null)}/>}
      <header className="adm-head">
        <h2>{isCreator ? 'Creator studio' : 'Template admin'} {user && <small className="adm-muted" style={{ fontSize: 14 }}>{user.displayName}</small>}</h2>
        <div style={{ display: 'flex', gap: 8 }}><button className="btn ghost sm" onClick={() => setShowPw(v => !v)}>Change password</button><button className="btn ghost sm" onClick={logout}>Log out</button></div>
      </header>
      {isCreator&&data&&<div className="stats-row">{[['draft','Drafts'],['review','In review'],['approved','Published by me']].map(([s,label])=><div key={s}><strong>{data.items.filter(t=>t.status===s).length}</strong>{label}</div>)}</div>}
      {!isCreator && data && <div className="stats-row">{[['approved', 'Live'], ['review', 'Waiting for you'], ['draft', 'Drafts']].map(([s, l]) => <div key={s}><strong>{data.items.filter(t => t.status === s).length}</strong>{l}</div>)}
        <div><strong>{new Set(data.items.map(t => t.createdByName ?? 'Imported')).size}</strong>Creators</div></div>}
      {reelAsk && <ReelDialog name={reelAsk.body.name ?? 'template'} initial={reelAsk.body.reel?.url ?? (typeof reelAsk.body.reel === 'string' ? reelAsk.body.reel : '')} onSubmit={sendWithReel} onCancel={() => setReelAsk(null)}/>}
      <nav className="adm-nav" aria-label="Sections">{tabs.map(([id, text]) => <button key={id} aria-pressed={tab === id} onClick={() => { setStat(''); setTab(id); }}>{text}</button>)}</nav>
      {tab==='published'&&<Published download={setPrelook}/>}
      {showPw && <ChangePassword onClose={() => setShowPw(false)}/>}
      {note && <p className={note.bad ? 'err' : ''} style={note.bad ? undefined : { color: OK }}>{note.text}</p>}

      {tab === 'add' && <>
      <h3>Add templates</h3>
      <p style={{ color: 'var(--m)', margin: '0 0 8px' }}>Choose .json files or paste the AI’s answer — code fences and extra chat text are fine. Nothing is saved yet: templates land in the list below where you can edit them, {isCreator ? 'then save them as drafts and send them to review. Only an admin can publish a template.' : 'then you send them to the review queue. Visitors only see a template after you approve it.'}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <label className="btn sm"><Upload size={14}/> Choose .json files<input type="file" accept=".json,application/json" multiple hidden onChange={onFiles}/></label>
        <textarea className="in" rows={3} style={{ flex: '1 1 320px', fontFamily: 'monospace' }} placeholder="…or paste the AI’s JSON here" value={paste} onChange={e => setPaste(e.target.value)}/>
        <button className="btn sm" disabled={busy || !paste.trim()} onClick={() => addTexts([['pasted JSON', paste]])}>Add to review</button>
      </div>
      <div style={{ ...box, marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
        <label style={field}>Or start from scratch — name<input className="in" placeholder="My new template" value={scratch.name} onChange={e => setScratch(s => ({ ...s, name: e.target.value }))}/></label>
        <label style={field}>Format<select className="in" value={scratch.format} onChange={e => setScratch(s => ({ ...s, format: e.target.value }))}><option value="vertical">Vertical 9:16</option><option value="horizontal">Horizontal 16:9</option><option value="square">Square 1:1</option></select></label>
        <label style={field}>Seconds<input className="in" type="number" min={1} style={{ width: 80 }} value={scratch.duration} onChange={e => setScratch(s => ({ ...s, duration: e.target.value }))}/></label>
        <label style={field}>Photos<input className="in" type="number" min={1} style={{ width: 80 }} value={scratch.photos} onChange={e => setScratch(s => ({ ...s, photos: e.target.value }))}/></label>
        <button className="btn sm" disabled={busy} onClick={newFromScratch}>Create blank template</button>
      </div>
      {importErrs.length > 0 && <ul style={{ margin: '10px 0', paddingLeft: 18, fontSize: 13, color: BAD }}>{importErrs.map((e, i) => <li key={i}>{e}</li>)}</ul>}

      {drafts.length > 0 && <div style={{ ...box, marginTop: 16 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>Check and edit before upload ({drafts.length})</h3>
          <button className="btn sm" disabled={busy || !okCount} onClick={uploadAll}><Upload size={14}/> {isCreator ? `Save ${okCount} as draft${okCount === 1 ? '' : 's'}` : `Send ${okCount} to review queue`}</button>
          <button className="btn ghost sm" onClick={() => { if (confirm('Discard all unsaved templates in this list?')) { setDrafts([]); setCur(c => (c?.kind === 'draft' ? null : c)); } }}>Discard all</button>
          {drafts.length - okCount > 0 && <span style={{ fontSize: 13, color: BAD }}>{drafts.length - okCount} need fixing</span>}
        </div>
        {drafts.map(d => { const c = d.check, id = c?.id ?? '', sel = cur?.kind === 'draft' && cur.key === d.key, name = tryParse(d.text)[0]?.name ?? id; return (
          <div key={d.key} style={{ flexWrap:"wrap", display: 'flex', gap: 10, alignItems: 'center', padding: '8px 4px', borderTop: '1px solid rgba(128,128,128,.25)', background: sel ? 'rgba(139,92,246,.10)' : undefined }}>
            <span title={c ? (c.ok ? 'Ready' : c.errors.join('\n')) : 'Checking…'} style={{ width: 10, height: 10, borderRadius: 9, flex: 'none', background: !c ? 'gray' : c.ok ? OK : BAD }}/>
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>{name || '(unnamed)'}</b> <small style={{ color: 'var(--m)' }}>{d.source}</small><br/>
              <small style={{ color: !c ? 'var(--m)' : c.ok ? (idCount[id] > 1 ? WARN : 'var(--m)') : BAD }}>
                {!c ? 'checking…' : !c.ok ? `${c.errors.length} problem${c.errors.length > 1 ? 's' : ''}: ${c.errors[0]}` : idCount[id] > 1 ? 'Same id appears twice in this list — the later one wins' : byId.get(id)?.status === 'approved' ? isCreator ? 'This id is already live — you cannot replace it. Rename it.' : 'Will REPLACE the live template with this id (it stays live)' : byId.has(id) ? isCreator ? 'Will replace your saved copy of this template' : 'Will replace the copy in the review queue' : isCreator ? 'New template → saved as a draft' : 'New template → goes to the review queue'}
                {c?.ok && c.warnings?.length ? ` · ⚠ ${c.warnings.length} warning${c.warnings.length > 1 ? 's' : ''}` : ''}</small></div>
            <div className="em-draft-actions">
            <button type="button" className="btn sm" disabled={busy||!c?.ok} onClick={()=>setPrelook({id,name,localBody:tryParse(d.text)[0]})}>Preview</button>
            <button type="button" className="btn sm" disabled={busy||!c?.ok} onClick={()=>showMusic({draft:d,name,body:tryParse(d.text)[0]})}>♫ Music</button>
            <button className="btn ghost sm" onClick={() => { setCur({ kind: 'draft', key: d.key }); focusEditor(); }}><Pencil size={13}/> Edit</button>
            <button className="btn ghost sm" onClick={() => preview(d, d.key)} title="Edit in the real editor; save sends it back to this list"><Eye size={13}/> Visual edit</button>
            <button className="btn ghost sm" onClick={() => dropDraft(d.key)} title="Remove from list"><Trash2 size={13}/></button></div>
          </div>); })}
      </div>}

      {results && <div style={{ ...box, marginTop: 16 }}><b>Upload result</b>
        <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>{results.map((r, i) => <li key={i} style={{ color: r.ok ? 'inherit' : BAD }}>
          <b>{r.id}</b> — {r.ok ? (r.replaced ? 'replaced the old version' : isCreator ? 'saved as a draft — send it to review from the My templates tab' : 'added to the review queue — approve it in the Templates tab to publish') : r.errors.join(' ')}{r.warnings?.length ? <em style={{ color: WARN }}> ⚠ {r.warnings.join(' ')}</em> : null}</li>)}</ul></div>}

      </>}

      {item && T && ['add','library'].includes(tab) && <div ref={edRef} style={{ ...box, marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>{cur.kind === 'draft' ? 'Editing (not saved yet)' : item.status === 'draft' ? 'Editing draft (not visible to visitors)' : item.status === 'review' ? 'Editing template in review (not visible to visitors)' : 'Editing LIVE template'} · {tryParse(item.text)[0]?.name}</h3>
        <TemplateForm item={item} T={T} canFeature={!isCreator} onPatch={(p) => patchItem(cur.kind, curId, p)} actions={<>
          {cur.kind === 'live' && <button className="btn sm" disabled={busy || !item.check?.ok} onClick={saveLive}>{item.status !== 'approved' ? 'Save changes' : 'Save & update live'}</button>}
          {cur.kind === 'live' && isCreator && item.status === 'draft' && <button className="btn sm" disabled={busy} onClick={() => submit([item.id])} title="Save your edits first, then send"><CheckCircle2 size={14}/> Send to review</button>}
          {cur.kind === 'live' && !isCreator && item.status !== 'approved' && <button className="btn sm" disabled={busy || !item.check?.ok} onClick={() => approve([item.id])} title="Save your edits first, then approve"><CheckCircle2 size={14}/> Approve &amp; publish</button>}
          <button className="btn ghost sm" onClick={() => preview(item, cur.kind === 'draft' ? cur.key : null)}><Eye size={13}/> {cur.kind === 'draft' ? 'Visual edit' : 'Preview unsaved JSON'}</button>
          <button className="btn ghost sm" onClick={closeDetails}>{cur.kind === 'draft' ? 'Done' : 'Close'}</button>
        </>}/>
        {cur.kind === 'draft' && <p style={{ color: 'var(--m)', fontSize: 13, marginBottom: 0 }}>Changes are kept in this list. Save them from the “Add new” tab.</p>}
      </div>}

      {tab==='library'&&<div style={{marginTop:12}}>
        {data&&user?.role==='admin'&&<><Storage usage={data.storage}/>
        <details style={{marginBlock:12}}><summary>Preview storage · Cloudflare KV</summary>
          {data.previewKV ? <p>Render since restart · {data.previewKV.hits} hits · {data.previewKV.misses} misses · {data.previewKV.writes} writes · {data.previewKV.errors} errors</p> : <p>Preview KV counters unavailable</p>}
          <small>Private preview cache holds up to 198 MB of JPEGs. Check Workers KV metrics for actual storage including music and direct reads.</small>
        </details></>}
        <button type="button" className="btn ghost sm" disabled={busy} onClick={()=>guard(load)}>Refresh library</button>
      </div>}
      {tab === 'library' && (data ? <TemplateLibrary memory={library} taxonomy={data.taxonomy} items={data.items} categories={T?.categories ?? []} isAdmin={!isCreator} actions={actions} creator={creator} key={creator}
        bulk={!isCreator && <>
          {reviewIds.length > 1 && <button className="btn sm" disabled={busy} onClick={() => confirm(`Approve and publish all ${reviewIds.length} templates in review?`) && approve(reviewIds)}>Approve all {reviewIds.length}</button>}
          {data.items.some(t => t.status === 'approved') && <button className="btn ghost sm" disabled={busy} onClick={unpublishAll}>Unpublish all</button>}
        </>}/> : <p className="adm-muted">Loading templates…</p>)}

      {tab === 'creators' && !isCreator && data && <CreatorBoard items={data.items} busy={busy} onApprove={approve} onUnpublish={(ids) => setStatus(ids, 'review')} onOpen={(n) => { setCreator(n); setTab('library'); }}/>}
      {tab === 'analytics' && data && <Analytics items={data.items} fullAdmin={user.role==='admin'} isAdmin={!isCreator} initial={stat} key={stat}/>}
      {tab === 'home' && !isCreator && can(user, 'categories') && data && <HomeOrder items={data.items} taxonomy={T} busy={busy} onSave={(taxonomy) => guard(async () => { await call('/admin/taxonomy', { method: 'PUT', body: { taxonomy: { ...data.taxonomy, ...taxonomy } } }); await wrote(); setTax(null); setNote('Home page order saved.'); })}/>}
      {tab === 'reports' && user?.role === 'admin' && <Reports/>}
      {tab==='assignments' && <Assignments key={user.id} admin={user.role==='admin'} refresh={wrote}/> }
      {tab === 'team' && user?.role === 'admin' && <TeamPanel meId={user.id}/>}
      {tab === 'music' && can(user, 'music') && (import.meta.env.VITE_MUSIC_URL ? <MusicAdmin user={user} items={data?.items??[]} refresh={wrote}/> : <p>Music hosting is not configured. Local audio import is available in the editor.</p>)}

      {tab === 'filters' && can(user, 'categories') && <>
      <h3 style={{ marginTop: 28 }}>Categories, festivals &amp; languages</h3>
      {tax == null ? <button className="btn ghost sm" disabled={!T} onClick={() => setTax(pretty(T))}>Edit filter chips (JSON)</button> : <>
        <textarea className="in" rows={14} spellCheck={false} style={{ fontFamily: 'monospace', fontSize: 12, width: '100%' }} value={tax} onChange={e => setTax(e.target.value)}/>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><button className="btn sm" disabled={busy} onClick={saveTax}>Save</button><button className="btn ghost sm" onClick={() => setTax(null)}>Close</button></div></>}
      </>}
    </div>);
}
