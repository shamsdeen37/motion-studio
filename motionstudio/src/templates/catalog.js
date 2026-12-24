import { withDefaults } from './taxonomyData';
import { validateTemplate } from '../editor/ops';
import { idbDel, idbGet, idbKeys, idbSet } from '../cache/cache';

/**
 * Template data layer. Two interchangeable sources behind the same functions:
 *   static (default): public/templates/manifest.json (listing data) + public/templates/data/<id>.json (body)
 *   api (VITE_TEMPLATE_API=https://host/api): Neon-backed Node API. The listing + a version number are cached in
 *     IndexedDB, so a returning visitor costs one tiny "is my version current?" request (and none at all for
 *     REVALIDATE_MS after that). Template bodies are cached per id + updatedAt and fetched only when opened.
 * Pages only ever call fetchPage / loadMeta / getTemplateBody, so nothing else changes between the two sources.
 */
const BASE = import.meta.env?.BASE_URL ?? '/';
const API = (import.meta.env?.VITE_TEMPLATE_API ?? '').replace(/\/$/, '');
const DRAFT = 'draft-', DRAFT_KEY = 'ms_draft:';
const REVALIDATE_MS = 5 * 60 * 1000; // how long a returning visitor trusts the cached listing without asking the server
const getJSON = async (url) => { const r = await fetch(url); if (!r.ok) throw Object.assign(new Error(`${r.status} ${url}`), { status: r.status }); return r.json(); };

/** API mode: IndexedDB copy of { version, taxonomy, items, checkedAt }, refreshed only when the server's version changed. */
async function loadApiManifest() {
    const cached = await idbGet('kv', 'manifest');
    if (cached && Date.now() - cached.checkedAt < REVALIDATE_MS) return cached;
    try {
        const r = await getJSON(`${API}/templates/manifest${cached ? `?v=${cached.version}` : ''}`);
        const m = r.notModified ? { ...cached, checkedAt: Date.now() } : { version: r.version, taxonomy: r.taxonomy, items: r.items, checkedAt: Date.now() };
        idbSet('kv', 'manifest', m);
        if (!r.notModified) pruneBodies(m.items); // drop cached bodies of deleted templates
        return m;
    } catch (e) {
        if (cached) return cached; // offline / server waking up: show what we already have
        throw e;
    }
}
async function pruneBodies(items) {
    const keep = new Set(items.map(t => t.id));
    for (const k of (await idbKeys('bodies')) ?? []) if (!keep.has(k)) idbDel('bodies', k);
}

let manifestP = null;
export function loadManifest() {
    manifestP ??= (API ? loadApiManifest() : getJSON(`${BASE}templates/manifest.json`)).catch(e => { manifestP = null; throw e; });
    return manifestP;
}

const tally = (items, key) => items.reduce((m, t) => (t[key] ? (m[t[key]] = (m[t[key]] ?? 0) + 1, m) : m), {});
/** { taxonomy, total, counts: { category, festival, lang } } — drives the filter chips. */
export async function loadMeta() {
    const m = await loadManifest();
    return { taxonomy: withDefaults(m.taxonomy), total: m.items.length, counts: { category: tally(m.items, 'category'), festival: tally(m.items, 'festival'), lang: tally(m.items, 'lang') } };
}

const SORTS = {
    trending: (a, b) => (b.featured - a.featured) || b.added.localeCompare(a.added) || a.id.localeCompare(b.id),
    new: (a, b) => b.added.localeCompare(a.added) || a.id.localeCompare(b.id),
    photos: (a, b) => a.requiredImages - b.requiredImages || a.id.localeCompare(b.id),
    az: (a, b) => a.name.localeCompare(b.name),
};
export const SORT_OPTIONS = [['trending', 'Trending'], ['new', 'Newest'], ['photos', 'Fewest photos'], ['az', 'A–Z']];

/** Filters + sorts + slices one page. Pure, so it is unit-tested and also usable server-side. */
export function queryItems(items, { cat, fest, lang, q, dur, sort = 'trending', page = 1, size = 24 } = {}, tax) {
    const needle = (q ?? '').trim().toLowerCase();
    const festLabel = (id) => { const f = tax?.festivals.find(x => x.id === id); return f ? `${f.label.en} ${f.label.ta}`.toLowerCase() : ''; };
    const catLabel = (id) => { const c = tax?.categories?.find(x => x.id === id); return c ? `${c.label?.en ?? ''} ${c.label?.ta ?? ''}` : ''; };
    const words = needle.split(/\s+/).filter(Boolean);
    const hit = (t) => (!cat || t.category === cat) && (!fest || t.festival === fest) && (!lang || t.lang === lang) && (!dur || t.duration === +dur)
        && (!words.length || words.every(w => `${t.name} ${t.tags.join(' ')} ${t.category} ${catLabel(t.category)} ${festLabel(t.festival)}`.toLowerCase().includes(w)));
    const all = items.filter(hit).sort(SORTS[sort] ?? SORTS.trending);
    const pages = Math.max(1, Math.ceil(all.length / size)), p = Math.min(Math.max(1, +page || 1), pages);
    return { items: all.slice((p - 1) * size, p * size), total: all.length, page: p, pages, size };
}

/** Filtering and paging run in the browser on the cached listing — browsing never touches the server. */
export async function fetchPage(params) {
    const m = await loadManifest();
    return queryItems(m.items, params, withDefaults(m.taxonomy));
}

async function fetchBody(id) {
    if (id.startsWith(DRAFT)) { // admin "Preview in editor": a template that is not saved on the server yet
        let raw = null; try { raw = sessionStorage.getItem(DRAFT_KEY + id); } catch { /* ignore */ }
        if (!raw) throw Object.assign(new Error('draft expired'), { status: 404 });
        return JSON.parse(raw);
    }
    if (!API) return getJSON(`${BASE}templates/data/${id}.json`);
    const item = (await loadManifest()).items.find(t => t.id === id);
    if (!item) throw Object.assign(new Error('missing'), { status: 404 }); // deleted (or never existed)
    const hit = await idbGet('bodies', id);
    if (hit?.v === item.v) return hit.tpl; // same id + same updatedAt -> no request at all
    const tpl = await getJSON(`${API}/templates/${id}?v=${item.v}`); // ?v makes the URL immutable, so the browser/CDN cache it too
    idbSet('bodies', id, { v: item.v, tpl });
    return tpl;
}

const bodies = new Map(), ready = new Map();
/** Already-loaded body, or undefined — lets the editor render synchronously when reopening a template. */
export const peekTemplateBody = (id) => ready.get(id);
/** Full template (layers, keyframes…) — fetched only when the editor opens it. Rejects on 404 / invalid. */
export function getTemplateBody(id) {
    if (!/^[a-z0-9_-]+$/.test(id)) return Promise.reject(Object.assign(new Error('bad id'), { status: 404 }));
    if (!bodies.has(id)) {
        bodies.set(id, fetchBody(id).then(t => {
            const bad = validateTemplate(t); if (bad) throw new Error(bad); ready.set(id, t); return t;
        }).catch(e => { bodies.delete(id); throw e; }));
    }
    return bodies.get(id);
}

/** Admin only: forget the cached listing + bodies so the next page load shows the change straight away (visitors pick it up within REVALIDATE_MS). */
export function resetCatalog() { manifestP = null; bodies.clear(); ready.clear(); idbDel('kv', 'manifest'); }

/** Admin only: hand an unsaved template to the editor. Open it at /editor/<id> (id must start with "draft-"). */
export function setDraftBody(id, tpl) {
    try { sessionStorage.setItem(DRAFT_KEY + id, JSON.stringify(tpl)); } catch { /* ignore */ }
    bodies.delete(id); ready.delete(id);
}
