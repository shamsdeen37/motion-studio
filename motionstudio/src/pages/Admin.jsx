import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Copy, Eye, Pencil, Star, Trash2, Undo2, Upload } from 'lucide-react';
import { labelOf } from '../templates/meta';
import { resetCatalog, setDraftBody } from '../templates/catalog';
import { API, DKEY, KEY, UKEY, call, clearSession, getUser, setSession } from './adminApi';
import TeamPanel from './TeamPanel';
import { idOf, metaFrom, parseLoose, payloadOf, pretty, sigOf, toDrafts, tryParse, uid } from './adminParse';

const OK = '#22c55e', BAD = '#ef4444', WARN = '#f59e0b';
const box = { padding: 16, border: '1px solid rgba(128,128,128,.3)', borderRadius: 12 };
const field = { display: 'grid', gap: 4, fontSize: 13 };

const BADGE = { draft: ['Draft', '#94a3b8'], review: ['In review', WARN], approved: ['Live', OK] };
const Badge = ({ s }) => { const [t, c] = BADGE[s] ?? [s, '#94a3b8']; return <span style={{ color: c, border: `1px solid ${c}`, borderRadius: 9, padding: '1px 8px', fontSize: 12, whiteSpace: 'nowrap' }}>{t}</span>; };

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

const loadDrafts = () => { try { return JSON.parse(sessionStorage.getItem(DKEY) ?? '[]').map(d => ({ ...d, check: null })); } catch { return []; } };

// every newly imported template gets its own id, so an upload never overwrites an older one
const autoId = (name) => `${String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'template'}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const withAutoId = (item) => { const [o] = tryParse(item.text); if (!o || typeof o !== 'object') return item; o.id = autoId(o.name); return { ...item, text: pretty(o) }; };

// ---------------------------------------------------------------- the editor used for BOTH new drafts and live templates
function TemplateForm({ item, T, onPatch, actions, canFeature = true }) {
    const [obj, parseErr] = useMemo(() => tryParse(item.text), [item.text]);
    const setMeta = (k, v) => onPatch({ meta: { ...item.meta, [k]: v } });
    const edit = (fn) => { const [o] = tryParse(item.text); if (o && typeof o === 'object') { fn(o); onPatch({ text: pretty(o) }); } };
    const c = item.check;
    const catMissing = T && item.meta.category && !T.categories.some(x => x.id === idOf(item.meta.category));
    const texts = Array.isArray(obj?.textLayers) ? obj.textLayers : [];

    return (<div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
        <label style={field}>Name<input className="in" value={obj?.name ?? ''} disabled={!obj} onChange={e => edit(o => { o.name = e.target.value; })}/></label>
        <label style={field}>ID (made automatically)<input className="in" value={obj?.id ?? ''} disabled readOnly/></label>
        <label style={field}>Reel link (optional, leave empty for none)<input className="in" type="url" placeholder="https://www.instagram.com/reel/…" value={obj?.reel?.url ?? (typeof obj?.reel === 'string' ? obj.reel : '')} disabled={!obj}
            onChange={e => edit(o => { const url = e.target.value.trim(); if (url) o.reel = { ...(typeof o.reel === 'object' ? o.reel : {}), url }; else delete o.reel; })}/>
          {obj?.reel && !String(obj.reel.url ?? obj.reel).startsWith('https://') && <span style={{ color: WARN }}>The link must start with https://</span>}</label>
        <label style={field}>Category<select className="in" value={item.meta.category ?? ''} onChange={e => setMeta('category', e.target.value)}><Opts list={T?.categories ?? []} cur={item.meta.category}/></select></label>
        <label style={field}>Festival<select className="in" value={item.meta.festival ?? ''} onChange={e => setMeta('festival', e.target.value)}><Opts list={T?.festivals ?? []} cur={item.meta.festival} blank="— none —"/></select></label>
        <label style={field}>Language<select className="in" value={item.meta.lang ?? 'en'} onChange={e => setMeta('lang', e.target.value)}><Opts list={T?.languages ?? []} cur={item.meta.lang}/></select></label>
        <label style={field}>Card text (hook)<input className="in" value={item.meta.hook ?? ''} maxLength={80} onChange={e => setMeta('hook', e.target.value)}/></label>
        <label style={field}>Tags (comma separated)<input className="in" value={item.meta.tags ?? ''} onChange={e => setMeta('tags', e.target.value)}/></label>
        <label style={field}>Thumbnail (https:// URL, or path under public/templates/)<input className="in" value={item.meta.thumb ?? ''} onChange={e => setMeta('thumb', e.target.value)}/></label>
        {canFeature && <label style={{ ...field, alignContent: 'end' }}><span><input type="checkbox" checked={!!item.meta.featured} onChange={e => setMeta('featured', e.target.checked)}/> Featured (shown first)</span></label>}
      </div>
      {catMissing && <p style={{ margin: 0, fontSize: 13, color: WARN }}>⚠ Category “{item.meta.category}” has no filter chip yet, so visitors can’t filter by it. Pick an existing one, or add it under “Categories, festivals &amp; languages” below.</p>}

      {texts.length > 0 && <details open><summary style={{ cursor: 'pointer', fontSize: 13 }}>Text on the video ({texts.length}) — quick edit</summary>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 8, marginTop: 8 }}>
          {texts.map((l, i) => <label key={i} style={field}><span style={{ color: 'var(--m)' }}>{l.id ?? `text ${i + 1}`} · {l.start}s–{l.end}s</span>
            <input className="in" value={l.text ?? ''} onChange={e => edit(o => { o.textLayers[i].text = e.target.value; })}/></label>)}
        </div></details>}

      <label style={field}>Template JSON (everything else — timing, layers, keyframes, effects)
        <textarea className="in" rows={18} spellCheck={false} style={{ fontFamily: 'monospace', fontSize: 12 }} value={item.text} onChange={e => onPatch({ text: e.target.value })}/></label>

      <div aria-live="polite" style={{ fontSize: 13 }}>
        {parseErr ? <span style={{ color: BAD }}>✗ Not valid JSON: {parseErr}</span>
          : !c ? <span style={{ color: 'var(--m)' }}>Checking…</span>
          : c.ok ? <span style={{ color: OK }}>✓ Passes all checks</span>
          : <div style={{ color: BAD }}>✗ Fix before uploading:<ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>{c.errors.map((e, i) => <li key={i}>{e}</li>)}</ul></div>}
        {!parseErr && c?.ok && c.warnings?.length > 0 && <ul style={{ margin: '4px 0 0', paddingLeft: 18, color: WARN }}>{c.warnings.map((w, i) => <li key={i}>⚠ {w}</li>)}</ul>}
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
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
        try { await call('/admin/password', { method: 'POST', body: { current: cur, next: nx } }); setCur(''); setNx(''); setMsg({ ok: true, text: 'Password changed.' }); }
        catch (err) { setMsg({ ok: false, text: err.message }); } finally { setBusy(false); }
    };
    return (<form onSubmit={submit} style={{ ...box, display: 'grid', gap: 8, maxWidth: 360, margin: '8px 0 16px' }}>
      <b>Change my password</b>
      <input className="in" type="password" autoComplete="current-password" placeholder="Current password" value={cur} onChange={e => setCur(e.target.value)}/>
      <input className="in" type="password" autoComplete="new-password" placeholder="New password (8+ characters)" value={nx} onChange={e => setNx(e.target.value)}/>
      {msg && <span style={{ fontSize: 13, color: msg.ok ? OK : BAD }}>{msg.text}</span>}
      <div style={{ display: 'flex', gap: 8 }}><button className="btn sm" disabled={busy || !cur || nx.length < 8}>Save password</button><button type="button" className="btn ghost sm" onClick={onClose}>Close</button></div>
    </form>);
}

// ---------------------------------------------------------------- page
export default function Admin() {
    const nav = useNavigate();
    const [authed, setAuthed] = useState(() => !!sessionStorage.getItem(KEY));
    const [user, setUser] = useState(getUser), [uname, setUname] = useState(''), [showPw, setShowPw] = useState(false);
    const [pw, setPw] = useState(''), [data, setData] = useState(null), [q, setQ] = useState(''), [busy, setBusy] = useState(false);
    const [note, setNoteState] = useState(null), [paste, setPaste] = useState(''), [tax, setTax] = useState(null);
    const [drafts, setDrafts] = useState(loadDrafts), [live, setLive] = useState(null), [cur, setCur] = useState(null);
    const [results, setResults] = useState(null), [importErrs, setImportErrs] = useState([]);
    const edRef = useRef(null);
    const [scratch, setScratch] = useState({ name: '', format: 'vertical', duration: 8, photos: 3 });
    const isCreator = user?.role === 'creator';
    const here = useLocation().pathname.startsWith('/creator') ? '/creator' : '/admin'; // creators work at /creator, admins at /admin
    useEffect(() => { if (user && isCreator !== (here === '/creator')) nav(isCreator ? '/creator' : '/admin', { replace: true }); }, [user, isCreator, here]);
    const setNote = (text, bad = false) => setNoteState(text ? { text, bad } : null);

    const guard = useCallback(async (fn) => {
        setBusy(true); setNoteState(null);
        try { return await fn(); } catch (e) { if (e.status === 401) setAuthed(false); setNoteState({ text: e.message, bad: true }); } finally { setBusy(false); }
    }, []);
    const load = useCallback(async () => setData(await call('/admin/templates')), []);
    const wrote = async () => { resetCatalog(); await load(); }; // after any change: drop this browser's cache + reload the table
    useEffect(() => { if (authed) guard(load); }, [authed, guard, load]);
    // a token from before accounts existed (or a cleared user entry): ask the server who this is
    useEffect(() => { if (authed && !user) call('/admin/me').then(r => { setUser(r.user); try { sessionStorage.setItem(UKEY, JSON.stringify(r.user)); } catch { /* ignore */ } }).catch(() => { }); }, [authed, user]);

    // drafts survive a refresh and the trip to the editor preview (sessionStorage = this tab only)
    useEffect(() => { try { sessionStorage.setItem(DKEY, JSON.stringify(drafts.map(({ check, ...d }) => d))); } catch { /* ignore */ } }, [drafts]);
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

    if (!API) return <div className="wrap sec"><h2>Admin</h2><p className="err">Set VITE_TEMPLATE_API (e.g. https://your-api.onrender.com/api) and rebuild.</p></div>;

    const login = (e) => { e.preventDefault(); guard(async () => { const r = await call('/admin/login', { method: 'POST', body: { username: uname, password: pw } }); setSession(r); setUser(r.user); setPw(''); setAuthed(true); }); };
    const logout = () => { clearSession(); setUser(null); setAuthed(false); setData(null); setShowPw(false); };
    const focusEditor = () => setTimeout(() => edRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);

    // ---- 1. bring JSON in (files or pasted AI output) -> drafts you can review and edit
    const addTexts = (texts) => guard(async () => {
        const fresh = [], errs = [];
        for (const [name, t] of texts) {
            try { const { drafts: ds, skipped } = toDrafts(parseLoose(t), name); fresh.push(...ds.map(withAutoId)); if (skipped) errs.push(`${name}: skipped ${skipped} item(s) that are not template objects.`); }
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
    const submit = (ids) => setStatus(ids, 'review');     // creator: ask an admin to review
    const withdraw = (ids) => setStatus(ids, 'draft');    // creator: take it back to keep editing
    const newFromScratch = () => guard(async () => {
        const p = new URLSearchParams({ name: scratch.name.trim() || 'New template', format: scratch.format, duration: String(scratch.duration), photos: String(scratch.photos) });
        const r = await call(`/admin/blank?${p}`);
        const [d] = await checkMany([withAutoId({ key: uid(), source: 'from scratch', meta: metaFrom({}, r.body), text: pretty(r.body), check: null })]);
        setDrafts(ds => [...ds, d]); setCur({ kind: 'draft', key: d.key }); setResults(null); focusEditor();
    });
    const unpublish = (id) => { if (confirm(`Hide "${id}" from visitors and move it back to review?`)) setStatus([id], 'review'); };

    const unpublishAll = () => {
        const ids = (data?.items ?? []).filter(t => t.status === 'approved').map(t => t.id);
        if (confirm(`Hide all ${ids.length} live templates from visitors and move them back to review?`)) setStatus(ids, 'review');
    };

    // ---- 3. edit templates that are already live
    const openLive = (id) => guard(async () => {
        const t = await call(`/admin/templates/${id}`);
        setLive({ id, status: t.status, meta: metaFrom(t.meta, t.body), text: pretty(t.body), check: null }); setCur({ kind: 'live', id }); focusEditor();
    });
    const saveLive = () => guard(async () => {
        const [body, err] = tryParse(live.text); if (err) throw new Error('Template JSON is not valid JSON.');
        const r = await call(`/admin/templates/${live.id}`, { method: 'PUT', body: { meta: live.meta, body } });
        await wrote(); if (r.status) setLive(l => (l ? { ...l, status: r.status } : l)); const tail = isCreator ? ' It is saved as a draft — press “Send to review” when it is ready.' : live.status === 'review' ? ' It is still in review — visitors can’t see it until you approve it.' : ' Visitors see it within a few minutes.';
        setNote(r.warnings?.length ? `Saved with warnings: ${r.warnings.join(' ')}${tail}` : `Saved.${tail}`);
    });
    const copyAsDraft = (id) => guard(async () => {
        const t = await call(`/admin/templates/${id}`);
        const body = { ...t.body, id: `${id}_copy`.slice(0, 80), name: `${t.body.name ?? id} (copy)` };
        const [d] = await checkMany([withAutoId({ key: uid(), source: `copy of ${id}`, meta: { ...metaFrom(t.meta, body), featured: false }, text: pretty(body), check: null })]);
        setDrafts(p => [...p, d]); setCur({ kind: 'draft', key: d.key }); focusEditor();
    });
    const toggleFeatured = (t) => guard(async () => { await call(`/admin/templates/${t.id}`, { method: 'PUT', body: { meta: { featured: !t.featured } } }); await wrote(); });
    const remove = (id) => { if (!confirm(`Delete "${id}" permanently?`)) return; guard(async () => { await call(`/admin/templates/${id}`, { method: 'DELETE' }); if (cur?.id === id) setCur(null); await wrote(); }); };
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

    const T = data?.taxonomy, needle = q.trim().toLowerCase(), byId = new Map((data?.items ?? []).map(t => [t.id, t]));
    const match = (t) => !needle || `${t.id} ${t.name} ${t.category} ${t.festival ?? ''}`.toLowerCase().includes(needle);
    const reviewRows = (data?.items ?? []).filter(t => t.status === 'review' && match(t));
    const reviewTotal = (data?.items ?? []).filter(t => t.status === 'review').length;
    const rows = (data?.items ?? []).filter(t => t.status !== 'review' && match(t));
    const mine = (data?.items ?? []).filter(match);
    const idCount = drafts.reduce((m, d) => (d.check?.ok ? (m[d.check.id] = (m[d.check.id] ?? 0) + 1, m) : m), {});
    const okCount = drafts.filter(d => d.check?.ok).length;

    return (<div className="wrap sec">
      <h2 style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>{user?.role === 'creator' ? 'My templates' : 'Template admin'}
        {user && <small style={{ fontSize: 13, fontWeight: 400, color: 'var(--m)' }}>{user.displayName} · {user.role}</small>}
        <button className="btn ghost sm" onClick={() => setShowPw(v => !v)}>Change password</button>
        <button className="btn ghost sm" onClick={logout}>Log out</button></h2>
      {showPw && <ChangePassword onClose={() => setShowPw(false)}/>}
      {note && <p className={note.bad ? 'err' : ''} style={note.bad ? undefined : { color: OK }}>{note.text}</p>}

      <h3>1 · Add templates</h3>
      <p style={{ color: 'var(--m)', margin: '0 0 8px' }}>Choose .json files or paste the AI’s answer — code fences and extra chat text are fine. Nothing is saved yet: templates land in the list below where you can edit them, {isCreator ? 'then save them as drafts and send them to review. Only an admin can publish a template.' : 'then you send them to the review queue. Visitors only see a template after you approve it.'}</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <label className="btn sm"><Upload size={14}/> Choose .json files<input type="file" accept=".json,application/json" multiple hidden onChange={onFiles}/></label>
        <textarea className="in" rows={3} style={{ flex: '1 1 320px', fontFamily: 'monospace' }} placeholder="…or paste the AI’s JSON here" value={paste} onChange={e => setPaste(e.target.value)}/>
        <button className="btn sm" disabled={busy || !paste.trim()} onClick={() => addTexts([['pasted JSON', paste]])}>Add to review</button>
      </div>
      <div style={{ ...box, marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
        <label style={field}>Or start from scratch — name<input className="in" placeholder="My new template" value={scratch.name} onChange={e => setScratch(s => ({ ...s, name: e.target.value }))}/></label>
        <label style={field}>Format<select className="in" value={scratch.format} onChange={e => setScratch(s => ({ ...s, format: e.target.value }))}><option value="vertical">Vertical 9:16</option><option value="horizontal">Horizontal 16:9</option><option value="square">Square 1:1</option></select></label>
        <label style={field}>Seconds<input className="in" type="number" min={1} max={120} style={{ width: 80 }} value={scratch.duration} onChange={e => setScratch(s => ({ ...s, duration: e.target.value }))}/></label>
        <label style={field}>Photos<input className="in" type="number" min={1} max={20} style={{ width: 80 }} value={scratch.photos} onChange={e => setScratch(s => ({ ...s, photos: e.target.value }))}/></label>
        <button className="btn sm" disabled={busy} onClick={newFromScratch}>Create blank template</button>
      </div>
      {importErrs.length > 0 && <ul style={{ margin: '10px 0', paddingLeft: 18, fontSize: 13, color: BAD }}>{importErrs.map((e, i) => <li key={i}>{e}</li>)}</ul>}

      {drafts.length > 0 && <div style={{ ...box, marginTop: 16 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>2 · Check &amp; edit before upload ({drafts.length})</h3>
          <button className="btn sm" disabled={busy || !okCount} onClick={uploadAll}><Upload size={14}/> {isCreator ? `Save ${okCount} as draft${okCount === 1 ? '' : 's'}` : `Send ${okCount} to review queue`}</button>
          <button className="btn ghost sm" onClick={() => { if (confirm('Discard all unsaved templates in this list?')) { setDrafts([]); setCur(c => (c?.kind === 'draft' ? null : c)); } }}>Discard all</button>
          {drafts.length - okCount > 0 && <span style={{ fontSize: 13, color: BAD }}>{drafts.length - okCount} need fixing</span>}
        </div>
        {drafts.map(d => { const c = d.check, id = c?.id ?? '', sel = cur?.kind === 'draft' && cur.key === d.key, name = tryParse(d.text)[0]?.name ?? id; return (
          <div key={d.key} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 4px', borderTop: '1px solid rgba(128,128,128,.25)', background: sel ? 'rgba(139,92,246,.10)' : undefined }}>
            <span title={c ? (c.ok ? 'Ready' : c.errors.join('\n')) : 'Checking…'} style={{ width: 10, height: 10, borderRadius: 9, flex: 'none', background: !c ? 'gray' : c.ok ? OK : BAD }}/>
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>{name || '(unnamed)'}</b> <small style={{ color: 'var(--m)' }}>{id} · {d.source}</small><br/>
              <small style={{ color: !c ? 'var(--m)' : c.ok ? (idCount[id] > 1 ? WARN : 'var(--m)') : BAD }}>
                {!c ? 'checking…' : !c.ok ? `${c.errors.length} problem${c.errors.length > 1 ? 's' : ''}: ${c.errors[0]}` : idCount[id] > 1 ? 'Same id appears twice in this list — the later one wins' : byId.get(id)?.status === 'approved' ? isCreator ? 'This id is already live — you cannot replace it. Rename it.' : 'Will REPLACE the live template with this id (it stays live)' : byId.has(id) ? isCreator ? 'Will replace your saved copy of this template' : 'Will replace the copy in the review queue' : isCreator ? 'New template → saved as a draft' : 'New template → goes to the review queue'}
                {c?.ok && c.warnings?.length ? ` · ⚠ ${c.warnings.length} warning${c.warnings.length > 1 ? 's' : ''}` : ''}</small></div>
            <button className="btn ghost sm" onClick={() => { setCur({ kind: 'draft', key: d.key }); focusEditor(); }}><Pencil size={13}/> Edit</button>
            <button className="btn ghost sm" onClick={() => preview(d, d.key)} title="Edit in the real editor; save sends it back to this list"><Eye size={13}/> Visual edit</button>
            <button className="btn ghost sm" onClick={() => dropDraft(d.key)} title="Remove from list"><Trash2 size={13}/></button>
          </div>); })}
      </div>}

      {results && <div style={{ ...box, marginTop: 16 }}><b>Upload result</b>
        <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>{results.map((r, i) => <li key={i} style={{ color: r.ok ? 'inherit' : BAD }}>
          <b>{r.id}</b> — {r.ok ? (r.replaced ? 'replaced the old version' : isCreator ? 'saved as a draft — send it to review from My templates below' : 'added to the review queue — approve it below to publish') : r.errors.join(' ')}{r.warnings?.length ? <em style={{ color: WARN }}> ⚠ {r.warnings.join(' ')}</em> : null}</li>)}</ul></div>}

      {item && T && <div ref={edRef} style={{ ...box, marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>{cur.kind === 'draft' ? 'Editing (not saved yet)' : item.status === 'draft' ? 'Editing draft (not visible to visitors)' : item.status === 'review' ? 'Editing template in review (not visible to visitors)' : 'Editing LIVE template'} · {tryParse(item.text)[0]?.id ?? curId}</h3>
        <TemplateForm item={item} T={T} canFeature={!isCreator} onPatch={(p) => patchItem(cur.kind, curId, p)} actions={<>
          {cur.kind === 'live' && <button className="btn sm" disabled={busy || !item.check?.ok} onClick={saveLive}>{item.status !== 'approved' ? 'Save changes' : 'Save & update live'}</button>}
          {cur.kind === 'live' && isCreator && item.status === 'draft' && <button className="btn sm" disabled={busy} onClick={() => submit([item.id])} title="Save your edits first, then send"><CheckCircle2 size={14}/> Send to review</button>}
          {cur.kind === 'live' && !isCreator && item.status !== 'approved' && <button className="btn sm" disabled={busy || !item.check?.ok} onClick={() => approve([item.id])} title="Save your edits first, then approve"><CheckCircle2 size={14}/> Approve &amp; publish</button>}
          <button className="btn ghost sm" onClick={() => preview(item, cur.kind === 'draft' ? cur.key : null)}><Eye size={13}/> {cur.kind === 'draft' ? 'Visual edit' : 'Preview unsaved JSON'}</button>
          <button className="btn ghost sm" onClick={() => setCur(null)}>{cur.kind === 'draft' ? 'Done' : 'Close'}</button>
        </>}/>
        {cur.kind === 'draft' && <p style={{ color: 'var(--m)', fontSize: 13, marginBottom: 0 }}>Changes are kept in this list. Use “Send … to review queue” above.</p>}
      </div>}

{isCreator ? (<>
      <h3 style={{ marginTop: 28 }}>My templates {data ? `(${mine.length})` : ''}</h3>
      <p style={{ color: 'var(--m)', margin: '0 0 8px', fontSize: 13 }}><b>Draft</b> = only you can see it. <b>In review</b> = waiting for an admin. <b>Live</b> = published; only an admin can change it (you can copy it as a new draft).</p>
      <input className="in" placeholder="Filter by name, id, category…" value={q} onChange={e => setQ(e.target.value)} style={{ marginBottom: 10, maxWidth: 360 }}/>
      {data && mine.length === 0 ? <p style={{ color: 'var(--m)' }}>You haven’t made any templates yet. Upload a JSON file above, or start from scratch.</p> : <div style={{ overflowX: 'auto' }}><table className="rt" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead><tr style={{ textAlign: 'left', color: 'var(--m)' }}><th>Name</th><th>Status</th><th>Category / festival</th><th>Len</th><th>Photos</th><th/></tr></thead>
        <tbody>{mine.map(t => (<tr key={t.id} style={{ borderTop: '1px solid rgba(128,128,128,.25)' }}>
          <td style={{ padding: '8px 6px' }}>{t.name}<br/><small style={{ color: 'var(--m)' }}>{t.id}</small></td>
          <td data-l="Status"><Badge s={t.status}/>{t.status === 'draft' && t.reviewNote && <><br/><small style={{ color: WARN }}>Admin: {t.reviewNote}</small></>}</td>
          <td data-l="Category / festival">{t.category}{t.festival ? ` · ${t.festival}` : ''}</td><td data-l="Len">{t.duration}s</td><td data-l="Photos">{t.requiredImages}</td>
          <td style={{ whiteSpace: 'nowrap' }}>
            {t.status !== 'approved' && <><button className="btn ghost sm" onClick={() => openLive(t.id)} title="Edit details and JSON"><Pencil size={13}/> Details</button> <Link className="btn ghost sm" to={`/editor/${t.id}?admin=1`} title="Open in the real editor"><Eye size={13}/> Visual edit</Link> </>}
            {t.status === 'draft' && <button className="btn sm" disabled={busy} onClick={() => submit([t.id])} title="Ask an admin to review and publish it"><CheckCircle2 size={13}/> Send to review</button>}
            {t.status === 'review' && <button className="btn sm" disabled={busy} onClick={() => withdraw([t.id])} title="Take it back so you can keep editing"><Undo2 size={13}/> Withdraw</button>}
            {t.status === 'approved' && <><Link className="btn ghost sm" to={`/editor/${t.id}`}>View</Link> <button className="btn ghost sm" onClick={() => copyAsDraft(t.id)} title="Make an editable copy as a new draft"><Copy size={13}/> Copy as draft</button></>}
            {t.status !== 'approved' && <> <button className="btn ghost sm" onClick={() => remove(t.id)} title="Delete"><Trash2 size={13}/></button></>}
          </td>
        </tr>))}</tbody></table></div>}
    </>) : (<>
      <h3 style={{ marginTop: 28 }}>3 · Review queue {data ? `(${reviewTotal})` : ''}</h3>
      <p style={{ color: 'var(--m)', margin: '0 0 8px', fontSize: 13 }}>Uploaded but <b>not visible to visitors</b>. Edit details/JSON, fix alignment in the visual editor, then approve to publish.</p>
      {reviewTotal > 1 && <button className="btn sm" style={{ marginBottom: 8 }} disabled={busy} onClick={() => confirm(`Approve and publish all ${reviewTotal} templates in review?`) && approve((data?.items ?? []).filter(t => t.status === 'review').map(t => t.id))}><CheckCircle2 size={14}/> Approve all {reviewTotal}</button>}
      {reviewTotal === 0 ? <p style={{ color: 'var(--m)' }}>Nothing waiting for review.</p> : <div style={{ overflowX: 'auto' }}><table className="rt" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead><tr style={{ textAlign: 'left', color: 'var(--m)' }}><th>Name</th><th>Category / festival</th><th>Lang</th><th>Len</th><th>Photos</th><th/></tr></thead>
        <tbody>{reviewRows.map(t => (<tr key={t.id} style={{ borderTop: '1px solid rgba(128,128,128,.25)', background: 'rgba(245,158,11,.07)' }}>
          <td style={{ padding: '8px 6px' }}>{t.name}<br/><small style={{ color: WARN }}>In review · {t.id} · by {t.createdByName ?? 'imported'}</small></td>
          <td data-l="Category / festival">{t.category}{t.festival ? ` · ${t.festival}` : ''}</td><td data-l="Lang">{t.lang}</td><td data-l="Len">{t.duration}s</td><td data-l="Photos">{t.requiredImages}</td>
          <td style={{ whiteSpace: 'nowrap' }}><button className="btn sm" disabled={busy} onClick={() => approve([t.id])} title="Publish to visitors"><CheckCircle2 size={13}/> Approve</button> <button className="btn ghost sm" disabled={busy} onClick={() => sendBack(t.id)} title="Return to the creator with a note"><Undo2 size={13}/> Send back</button> <Link className="btn ghost sm" to={`/editor/${t.id}?admin=1`} title="Open in the real editor to adjust alignment, then Save to database"><Eye size={13}/> Visual edit</Link> <button className="btn ghost sm" onClick={() => openLive(t.id)} title="Edit details and JSON"><Pencil size={13}/> Details</button> <button className="btn ghost sm" onClick={() => remove(t.id)} title="Delete"><Trash2 size={13}/></button></td>
        </tr>))}</tbody></table></div>}

      <h3 style={{ marginTop: 28 }}>Live and draft templates {data ? `(${data.items.length - reviewTotal})` : ''}</h3>
      <input className="in" placeholder="Filter by name, id, category, festival…" value={q} onChange={e => setQ(e.target.value)} style={{ marginBottom: 10, maxWidth: 360 }}/>
      {data?.items.some(t => t.status === 'approved') && <button className="btn ghost sm" style={{ marginBottom: 10, marginLeft: 8 }} disabled={busy} onClick={unpublishAll}><Undo2 size={14}/> Send all live to review</button>}
      <div style={{ overflowX: 'auto' }}><table className="rt" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead><tr style={{ textAlign: 'left', color: 'var(--m)' }}><th>Name</th><th>Category / festival</th><th>Lang</th><th>Len</th><th>Photos</th><th/><th/></tr></thead>
        <tbody>{rows.map(t => (<tr key={t.id} style={{ borderTop: '1px solid rgba(128,128,128,.25)' }}>
          <td style={{ padding: '8px 6px' }}>{t.name}<br/><small style={{ color: t.status === 'draft' ? WARN : 'var(--m)' }}>{t.status === 'draft' ? 'Draft (not live) · ' : ''}{t.id} · by {t.createdByName ?? 'imported'}</small></td>
          <td data-l="Category / festival">{t.category}{t.festival ? ` · ${t.festival}` : ''}</td><td data-l="Lang">{t.lang}</td><td data-l="Len">{t.duration}s</td><td data-l="Photos">{t.requiredImages}</td>
          <td><button className="btn ghost sm" title="Featured (shown first in Trending)" onClick={() => toggleFeatured(t)}><Star size={13} fill={t.featured ? 'currentColor' : 'none'}/></button></td>
          <td style={{ whiteSpace: 'nowrap' }}><Link className="btn sm" to={`/editor/${t.id}?admin=1`} title="Open in the real editor and save changes to the database">Visual edit</Link> <Link className="btn ghost sm" to={`/editor/${t.id}`} title="Open as a visitor sees it">View</Link> <button className="btn ghost sm" onClick={() => openLive(t.id)} title="Edit details and JSON"><Pencil size={13}/> Details</button> <button className="btn ghost sm" onClick={() => unpublish(t.id)} title="Hide from visitors and move back to review"><Undo2 size={13}/> To review</button> <button className="btn ghost sm" onClick={() => copyAsDraft(t.id)} title="Copy into the review list as a new template"><Copy size={13}/></button> <button className="btn ghost sm" onClick={() => remove(t.id)} title="Delete"><Trash2 size={13}/></button></td>
        </tr>))}</tbody></table></div>

    </>)}

      {user?.role === 'admin' && <TeamPanel meId={user.id}/>}

      {!isCreator && <>
      <h3 style={{ marginTop: 28 }}>Categories, festivals &amp; languages</h3>
      {tax == null ? <button className="btn ghost sm" disabled={!T} onClick={() => setTax(pretty(T))}>Edit filter chips (JSON)</button> : <>
        <textarea className="in" rows={14} spellCheck={false} style={{ fontFamily: 'monospace', fontSize: 12, width: '100%' }} value={tax} onChange={e => setTax(e.target.value)}/>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><button className="btn sm" disabled={busy} onClick={saveTax}>Save</button><button className="btn ghost sm" onClick={() => setTax(null)}>Close</button></div></>}
      </>}
    </div>);
}
