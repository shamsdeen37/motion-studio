import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Eye, Pencil, Star, Trash2, Upload } from 'lucide-react';
import { labelOf } from '../templates/meta';
import { resetCatalog, setDraftBody } from '../templates/catalog';
import { idOf, metaFrom, parseLoose, payloadOf, pretty, sigOf, toDrafts, tryParse, uid } from './adminParse';

const API = (import.meta.env?.VITE_TEMPLATE_API ?? '').replace(/\/$/, '');
const KEY = 'ms_admin_token', DKEY = 'ms_admin_drafts';
const OK = '#22c55e', BAD = '#ef4444', WARN = '#f59e0b';
const box = { padding: 16, border: '1px solid rgba(128,128,128,.3)', borderRadius: 12 };
const field = { display: 'grid', gap: 4, fontSize: 13 };

async function call(path, { method = 'GET', body } = {}) {
    const token = sessionStorage.getItem(KEY);
    const r = await fetch(`${API}${path}`, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && token) sessionStorage.removeItem(KEY);
    if (!r.ok) throw Object.assign(new Error(data.error ?? `Request failed (${r.status})`), { status: r.status });
    return data;
}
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

// ---------------------------------------------------------------- the editor used for BOTH new drafts and live templates
function TemplateForm({ item, T, onPatch, idLocked, actions }) {
    const [obj, parseErr] = useMemo(() => tryParse(item.text), [item.text]);
    const setMeta = (k, v) => onPatch({ meta: { ...item.meta, [k]: v } });
    const edit = (fn) => { const [o] = tryParse(item.text); if (o && typeof o === 'object') { fn(o); onPatch({ text: pretty(o) }); } };
    const c = item.check;
    const catMissing = T && item.meta.category && !T.categories.some(x => x.id === idOf(item.meta.category));
    const texts = Array.isArray(obj?.textLayers) ? obj.textLayers : [];

    return (<div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
        <label style={field}>Name<input className="in" value={obj?.name ?? ''} disabled={!obj} onChange={e => edit(o => { o.name = e.target.value; })}/></label>
        <label style={field}>ID {idLocked ? '(fixed once saved)' : '(a-z, 0-9, _ -)'}<input className="in" value={obj?.id ?? ''} disabled={!obj || idLocked} onChange={e => edit(o => { o.id = e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 80); })}/></label>
        <label style={field}>Category<select className="in" value={item.meta.category ?? ''} onChange={e => setMeta('category', e.target.value)}><Opts list={T?.categories ?? []} cur={item.meta.category}/></select></label>
        <label style={field}>Festival<select className="in" value={item.meta.festival ?? ''} onChange={e => setMeta('festival', e.target.value)}><Opts list={T?.festivals ?? []} cur={item.meta.festival} blank="— none —"/></select></label>
        <label style={field}>Language<select className="in" value={item.meta.lang ?? 'en'} onChange={e => setMeta('lang', e.target.value)}><Opts list={T?.languages ?? []} cur={item.meta.lang}/></select></label>
        <label style={field}>Card text (hook)<input className="in" value={item.meta.hook ?? ''} maxLength={80} onChange={e => setMeta('hook', e.target.value)}/></label>
        <label style={field}>Tags (comma separated)<input className="in" value={item.meta.tags ?? ''} onChange={e => setMeta('tags', e.target.value)}/></label>
        <label style={field}>Thumbnail (https:// URL, or path under public/templates/)<input className="in" value={item.meta.thumb ?? ''} onChange={e => setMeta('thumb', e.target.value)}/></label>
        <label style={{ ...field, alignContent: 'end' }}><span><input type="checkbox" checked={!!item.meta.featured} onChange={e => setMeta('featured', e.target.checked)}/> Featured (shown first)</span></label>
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

// ---------------------------------------------------------------- page
export default function Admin() {
    const nav = useNavigate();
    const [authed, setAuthed] = useState(() => !!sessionStorage.getItem(KEY));
    const [pw, setPw] = useState(''), [data, setData] = useState(null), [q, setQ] = useState(''), [busy, setBusy] = useState(false);
    const [note, setNoteState] = useState(null), [paste, setPaste] = useState(''), [tax, setTax] = useState(null);
    const [drafts, setDrafts] = useState(loadDrafts), [live, setLive] = useState(null), [cur, setCur] = useState(null);
    const [results, setResults] = useState(null), [importErrs, setImportErrs] = useState([]);
    const edRef = useRef(null);
    const setNote = (text, bad = false) => setNoteState(text ? { text, bad } : null);

    const guard = useCallback(async (fn) => {
        setBusy(true); setNoteState(null);
        try { return await fn(); } catch (e) { if (e.status === 401) setAuthed(false); setNoteState({ text: e.message, bad: true }); } finally { setBusy(false); }
    }, []);
    const load = useCallback(async () => setData(await call('/admin/templates')), []);
    const wrote = async () => { resetCatalog(); await load(); }; // after any change: drop this browser's cache + reload the table
    useEffect(() => { if (authed) guard(load); }, [authed, guard, load]);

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

    const login = (e) => { e.preventDefault(); guard(async () => { const r = await call('/admin/login', { method: 'POST', body: { password: pw } }); sessionStorage.setItem(KEY, r.token); setPw(''); setAuthed(true); }); };
    const logout = () => { sessionStorage.removeItem(KEY); setAuthed(false); setData(null); };
    const focusEditor = () => setTimeout(() => edRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);

    // ---- 1. bring JSON in (files or pasted AI output) -> drafts you can review and edit
    const addTexts = (texts) => guard(async () => {
        const fresh = [], errs = [];
        for (const [name, t] of texts) {
            try { const { drafts: ds, skipped } = toDrafts(parseLoose(t), name); fresh.push(...ds); if (skipped) errs.push(`${name}: skipped ${skipped} item(s) that are not template objects.`); }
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
    });

    // ---- 3. edit templates that are already live
    const openLive = (id) => guard(async () => {
        const t = await call(`/admin/templates/${id}`);
        setLive({ id, meta: metaFrom(t.meta, t.body), text: pretty(t.body), check: null }); setCur({ kind: 'live', id }); focusEditor();
    });
    const saveLive = () => guard(async () => {
        const [body, err] = tryParse(live.text); if (err) throw new Error('Template JSON is not valid JSON.');
        const r = await call(`/admin/templates/${live.id}`, { method: 'PUT', body: { meta: live.meta, body } });
        await wrote(); setNote(r.warnings?.length ? `Saved with warnings: ${r.warnings.join(' ')}` : 'Saved. Visitors see it within a few minutes.');
    });
    const copyAsDraft = (id) => guard(async () => {
        const t = await call(`/admin/templates/${id}`);
        const body = { ...t.body, id: `${id}_copy`.slice(0, 80), name: `${t.body.name ?? id} (copy)` };
        const [d] = await checkMany([{ key: uid(), source: `copy of ${id}`, meta: { ...metaFrom(t.meta, body), featured: false }, text: pretty(body), check: null }]);
        setDrafts(p => [...p, d]); setCur({ kind: 'draft', key: d.key }); focusEditor();
    });
    const toggleFeatured = (t) => guard(async () => { await call(`/admin/templates/${t.id}`, { method: 'PUT', body: { meta: { featured: !t.featured } } }); await wrote(); });
    const remove = (id) => { if (!confirm(`Delete "${id}" permanently?`)) return; guard(async () => { await call(`/admin/templates/${id}`, { method: 'DELETE' }); if (cur?.id === id) setCur(null); await wrote(); }); };
    const dropDraft = (key) => { setDrafts(ds => ds.filter(d => d.key !== key)); if (cur?.key === key) setCur(null); };

    // ---- preview any (even unsaved) template in the real editor; the browser Back button returns here with drafts intact
    const preview = (it) => {
        const [b, err] = tryParse(it.text);
        if (err || !b || typeof b !== 'object') return setNote(`Fix the JSON first: ${err ?? 'not an object'}`, true);
        const id = `draft-${idOf(b.id ?? b.name) || 'preview'}`;
        setDraftBody(id, { ...b, id }); nav(`/editor/${id}`);
    };

    const saveTax = () => guard(async () => {
        const [taxonomy, err] = tryParse(tax); if (err) throw new Error('Taxonomy is not valid JSON.');
        await call('/admin/taxonomy', { method: 'PUT', body: { taxonomy } }); await wrote(); setNote('Taxonomy saved.');
    });

    if (!authed) return (<div className="wrap sec" style={{ maxWidth: 420 }}><h2>Admin</h2>
      <form onSubmit={login} style={{ display: 'grid', gap: 10 }}>
        <input className="in" type="password" placeholder="Admin password" value={pw} onChange={e => setPw(e.target.value)} autoFocus/>
        <button className="btn" disabled={busy || !pw}>Log in</button>{note && <p className="err">{note.text}</p>}
      </form><p style={{ color: 'var(--m)', fontSize: 13 }}>The server may need up to a minute to wake up after being idle.</p></div>);

    const T = data?.taxonomy, needle = q.trim().toLowerCase(), liveIds = new Set((data?.items ?? []).map(t => t.id));
    const rows = (data?.items ?? []).filter(t => !needle || `${t.id} ${t.name} ${t.category} ${t.festival ?? ''}`.toLowerCase().includes(needle));
    const idCount = drafts.reduce((m, d) => (d.check?.ok ? (m[d.check.id] = (m[d.check.id] ?? 0) + 1, m) : m), {});
    const okCount = drafts.filter(d => d.check?.ok).length;

    return (<div className="wrap sec">
      <h2>Template admin <button className="btn ghost sm" onClick={logout}>Log out</button></h2>
      {note && <p className={note.bad ? 'err' : ''} style={note.bad ? undefined : { color: OK }}>{note.text}</p>}

      <h3>1 · Add templates</h3>
      <p style={{ color: 'var(--m)', margin: '0 0 8px' }}>Choose .json files or paste the AI’s answer — code fences and extra chat text are fine. Nothing is saved yet: templates land in the review list below where you can edit them first.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <label className="btn sm"><Upload size={14}/> Choose .json files<input type="file" accept=".json,application/json" multiple hidden onChange={onFiles}/></label>
        <textarea className="in" rows={3} style={{ flex: '1 1 320px', fontFamily: 'monospace' }} placeholder="…or paste the AI’s JSON here" value={paste} onChange={e => setPaste(e.target.value)}/>
        <button className="btn sm" disabled={busy || !paste.trim()} onClick={() => addTexts([['pasted JSON', paste]])}>Add to review</button>
      </div>
      {importErrs.length > 0 && <ul style={{ margin: '10px 0', paddingLeft: 18, fontSize: 13, color: BAD }}>{importErrs.map((e, i) => <li key={i}>{e}</li>)}</ul>}

      {drafts.length > 0 && <div style={{ ...box, marginTop: 16 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
          <h3 style={{ margin: 0 }}>2 · Review &amp; edit ({drafts.length})</h3>
          <button className="btn sm" disabled={busy || !okCount} onClick={uploadAll}><Upload size={14}/> Upload {okCount} ready</button>
          <button className="btn ghost sm" onClick={() => { if (confirm('Discard all unsaved templates in this list?')) { setDrafts([]); setCur(c => (c?.kind === 'draft' ? null : c)); } }}>Discard all</button>
          {drafts.length - okCount > 0 && <span style={{ fontSize: 13, color: BAD }}>{drafts.length - okCount} need fixing</span>}
        </div>
        {drafts.map(d => { const c = d.check, id = c?.id ?? '', sel = cur?.kind === 'draft' && cur.key === d.key, name = tryParse(d.text)[0]?.name ?? id; return (
          <div key={d.key} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '8px 4px', borderTop: '1px solid rgba(128,128,128,.25)', background: sel ? 'rgba(139,92,246,.10)' : undefined }}>
            <span title={c ? (c.ok ? 'Ready' : c.errors.join('\n')) : 'Checking…'} style={{ width: 10, height: 10, borderRadius: 9, flex: 'none', background: !c ? 'gray' : c.ok ? OK : BAD }}/>
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>{name || '(unnamed)'}</b> <small style={{ color: 'var(--m)' }}>{id} · {d.source}</small><br/>
              <small style={{ color: !c ? 'var(--m)' : c.ok ? (idCount[id] > 1 ? WARN : 'var(--m)') : BAD }}>
                {!c ? 'checking…' : !c.ok ? `${c.errors.length} problem${c.errors.length > 1 ? 's' : ''}: ${c.errors[0]}` : idCount[id] > 1 ? 'Same id appears twice in this list — the later one wins' : liveIds.has(id) ? 'Will REPLACE the live template with this id' : 'New template'}
                {c?.ok && c.warnings?.length ? ` · ⚠ ${c.warnings.length} warning${c.warnings.length > 1 ? 's' : ''}` : ''}</small></div>
            <button className="btn ghost sm" onClick={() => { setCur({ kind: 'draft', key: d.key }); focusEditor(); }}><Pencil size={13}/> Edit</button>
            <button className="btn ghost sm" onClick={() => preview(d)} title="Open in the real editor, unsaved"><Eye size={13}/> Preview</button>
            <button className="btn ghost sm" onClick={() => dropDraft(d.key)} title="Remove from list"><Trash2 size={13}/></button>
          </div>); })}
      </div>}

      {results && <div style={{ ...box, marginTop: 16 }}><b>Upload result</b>
        <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>{results.map((r, i) => <li key={i} style={{ color: r.ok ? 'inherit' : BAD }}>
          <b>{r.id}</b> — {r.ok ? (r.replaced ? 'replaced the old version' : 'added') : r.errors.join(' ')}{r.warnings?.length ? <em style={{ color: WARN }}> ⚠ {r.warnings.join(' ')}</em> : null}</li>)}</ul></div>}

      {item && T && <div ref={edRef} style={{ ...box, marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>{cur.kind === 'draft' ? 'Editing (not saved yet)' : 'Editing live template'} · {tryParse(item.text)[0]?.id ?? curId}</h3>
        <TemplateForm item={item} T={T} idLocked={cur.kind === 'live'} onPatch={(p) => patchItem(cur.kind, curId, p)} actions={<>
          {cur.kind === 'live' && <button className="btn sm" disabled={busy || !item.check?.ok} onClick={saveLive}>Save changes</button>}
          <button className="btn ghost sm" onClick={() => preview(item)}><Eye size={13}/> Preview in editor</button>
          <button className="btn ghost sm" onClick={() => setCur(null)}>{cur.kind === 'draft' ? 'Done' : 'Close'}</button>
        </>}/>
        {cur.kind === 'draft' && <p style={{ color: 'var(--m)', fontSize: 13, marginBottom: 0 }}>Changes are kept in this list. Use “Upload … ready” above to publish.</p>}
      </div>}

      <h3 style={{ marginTop: 28 }}>Live templates {data ? `(${data.items.length})` : ''}</h3>
      <input className="in" placeholder="Filter by name, id, category, festival…" value={q} onChange={e => setQ(e.target.value)} style={{ marginBottom: 10, maxWidth: 360 }}/>
      <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead><tr style={{ textAlign: 'left', color: 'var(--m)' }}><th>Name</th><th>Category / festival</th><th>Lang</th><th>Len</th><th>Photos</th><th/><th/></tr></thead>
        <tbody>{rows.map(t => (<tr key={t.id} style={{ borderTop: '1px solid rgba(128,128,128,.25)' }}>
          <td style={{ padding: '8px 6px' }}>{t.name}<br/><small style={{ color: 'var(--m)' }}>{t.id}</small></td>
          <td>{t.category}{t.festival ? ` · ${t.festival}` : ''}</td><td>{t.lang}</td><td>{t.duration}s</td><td>{t.requiredImages}</td>
          <td><button className="btn ghost sm" title="Featured (shown first in Trending)" onClick={() => toggleFeatured(t)}><Star size={13} fill={t.featured ? 'currentColor' : 'none'}/></button></td>
          <td style={{ whiteSpace: 'nowrap' }}><Link className="btn ghost sm" to={`/editor/${t.id}`}>Open</Link> <button className="btn ghost sm" onClick={() => openLive(t.id)}><Pencil size={13}/> Edit</button> <button className="btn ghost sm" onClick={() => copyAsDraft(t.id)} title="Copy into the review list as a new template"><Copy size={13}/></button> <button className="btn ghost sm" onClick={() => remove(t.id)} title="Delete"><Trash2 size={13}/></button></td>
        </tr>))}</tbody></table></div>

      <h3 style={{ marginTop: 28 }}>Categories, festivals &amp; languages</h3>
      {tax == null ? <button className="btn ghost sm" disabled={!T} onClick={() => setTax(pretty(T))}>Edit filter chips (JSON)</button> : <>
        <textarea className="in" rows={14} spellCheck={false} style={{ fontFamily: 'monospace', fontSize: 12, width: '100%' }} value={tax} onChange={e => setTax(e.target.value)}/>
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}><button className="btn sm" disabled={busy} onClick={saveTax}>Save</button><button className="btn ghost sm" onClick={() => setTax(null)}>Close</button></div></>}
    </div>);
}
