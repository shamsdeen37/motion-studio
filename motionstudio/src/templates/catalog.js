import {syncSheets} from '../cache/previewSheets';
import {NEW_CAT,newRow,selected} from './newlyAdded';
import { withDefaults } from './taxonomyData';
import {report} from '../reports';
import { API } from './apiConfig';
import { idbDel, idbGet, idbKeys, idbSet } from '../cache/cache';

// Production uses the configured API; fixture templates are opt-in during development/tests.
// Metadata may be cached; public timeline bodies are not saved in the browsing cache.
const BASE = import.meta.env?.BASE_URL ?? '/';
export const DEMO_MODE = import.meta.env.MODE === 'test' || (import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE === '1');
const CONFIG_ERROR = 'Template service is not configured. Connect the EditMinute API.';
const needAPI = () => { if (!API && !DEMO_MODE) throw issue('configuration',CONFIG_ERROR); };
let cleanupStarted=false;
function discardLegacyBodies(){if(cleanupStarted)return;cleanupStarted=true;void idbKeys('bodies').then(keys=>Promise.all((keys??[]).map(k=>idbDel('bodies',k)))).catch(()=>{});}
const DRAFT = 'draft-', DRAFT_KEY = 'ms_draft:';
const MANIFEST_KEY='manifest-v2:'+API;
const REVALIDATE_MS = 5 * 60 * 1000; // how long a returning visitor trusts the cached listing without asking the server
const issue=(code,message,status)=>Object.assign(new Error(message),{code,status});
export function catalogErrorText(error){
    if(error?.code==='configuration')return 'The template API has not been configured. Set VITE_TEMPLATE_API and restart the frontend.';
    if(error?.code==='timeout')return 'The template service is taking longer than expected. It may be starting up. Try again shortly.';
    if(error?.status===429)return 'Too many requests. Wait a minute and try again.';
    if(error?.status===403)return 'The template service refused this site origin. Check the backend CORS configuration.';
    if(error?.status===404||error?.code==='response')return 'The configured server is not returning a valid template catalog. Check the API address and version.';
    if(error?.status>=500)return 'The template service or database is temporarily unavailable.';
    return 'Could not connect to the template service. Check your connection and try again in a moment.';
}
const getJSON=async(url)=>{
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90_000);
    try{
      let r;try{r=await fetch(url,{signal:controller.signal,cache:'no-cache'})}catch(e){throw issue(controller.signal.aborted?'timeout':'network','Could not connect to the template service.')}
      if(!r.ok)throw issue('http','Template request failed.',r.status);
      try{return await r.json()}catch{throw issue('response','Invalid template catalog response.')}
    }finally{clearTimeout(timer)}
};
function cleanManifest(r){
    if(!r||!Array.isArray(r.items))throw issue('response','Invalid template catalog response.');
    const items=r.items.filter(t=>t&&typeof t.id==='string'&&/^[a-z0-9_-]{1,100}$/.test(t.id)).map(t=>({...t,
      name:String(t.name??t.id),added:String(t.added??''),tags:Array.isArray(t.tags)?t.tags.filter(x=>typeof x==='string'):[],
      category:typeof t.category==='string'?t.category:'general',featured:!!t.featured,requiredImages:Math.max(0,Number(t.requiredImages)||0),
      duration:Math.max(0,Number(t.duration)||0),width:Number(t.width)||1080,height:Number(t.height)||1920
    }));
    const tax=r.taxonomy&&typeof r.taxonomy==='object'&&!Array.isArray(r.taxonomy)?r.taxonomy:{};
    const taxonomy={...tax,categories:Array.isArray(tax.categories)?tax.categories:[],festivals:Array.isArray(tax.festivals)?tax.festivals:[],languages:Array.isArray(tax.languages)?tax.languages:[]};
    return {...r,items,taxonomy};
}
async function loadApiManifest(force=false){
    discardLegacyBodies();
    const cached=await idbGet('kv',MANIFEST_KEY).catch(()=>null);
    if(!force&&cached&&Date.now()-cached.checkedAt<REVALIDATE_MS)return cleanManifest(cached);
    try{
      const query=cached&&!force?'?v='+encodeURIComponent(cached.version):'';
      const r=await getJSON(API+'/templates/manifest'+query);
      const m=cleanManifest(r.notModified?{...cached,checkedAt:Date.now()}:{version:r.version,taxonomy:r.taxonomy,items:r.items,checkedAt:Date.now()});
      if(r.notModified&&!cached)throw issue('response','Invalid catalog version response.');
      void idbSet('kv',MANIFEST_KEY,m);
      return m;
    }catch(e){
      if(cached?.items?.length)return {...cleanManifest(cached),stale:true};
      throw e;
    }
}
let manifestP=null,loadedAt=0,forceNext=false;
export const CATALOG_REFRESH='motionstudio:catalog-refresh';
export function retryCatalog(){
    syncSheets();manifestP=null;forceNext=true;
    if(typeof window!=='undefined')window.dispatchEvent(new Event(CATALOG_REFRESH));
}
export function loadManifest(){
    if(API&&manifestP&&Date.now()-loadedAt>REVALIDATE_MS)manifestP=null;
    if(!manifestP){
      const force=forceNext;forceNext=false;loadedAt=Date.now();
      const p=Promise.resolve().then(()=>{needAPI();return API?loadApiManifest(force):getJSON(BASE+'templates/manifest.json').then(cleanManifest)}).catch(e=>{report('catalog');if(manifestP===p)manifestP=null;throw e});
      if(API)p.then(m=>{if(manifestP===p)syncSheets(API,m,REVALIDATE_MS)}).catch(()=>{});
      manifestP=p;
    }
    return manifestP;
}

const tally = (items, key) => items.reduce((m, t) => (t[key] ? (m[t[key]] = (m[t[key]] ?? 0) + 1, m) : m), {});
/** { taxonomy, total, counts: { category, festival, lang } } — drives the filter chips. */
export async function loadMeta() {
    const m = await loadManifest();
    return { taxonomy: withDefaults(m.taxonomy), total: m.items.length, stale: !!m.stale, counts: { category: tally(m.items, 'category'), festival: tally(m.items, 'festival'), lang: tally(m.items, 'lang') } };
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
    const curated = cat === NEW_CAT;
    const hit = (t) => (curated || !cat || t.category === cat) && (!fest || t.festival === fest) && (!lang || t.lang === lang) && (!dur || t.duration === +dur)
        && (!words.length || words.every(w => `${t.name} ${t.tags.join(' ')} ${t.category} ${catLabel(t.category)} ${festLabel(t.festival)}`.toLowerCase().includes(w)));
    const all = (curated ? selected(newRow(tax),items) : items).filter(hit);
    if (!curated || sort !== 'trending') all.sort(SORTS[sort] ?? SORTS.trending);
    const pages = Math.max(1, Math.ceil(all.length / size)), p = Math.min(Math.max(1, +page || 1), pages);
    return { items: all.slice((p - 1) * size, p * size), total: all.length, page: p, pages, size };
}

/** Filtering and paging run in the browser on the cached listing — browsing never touches the server. */
export async function fetchPage(params) {
    const m = await loadManifest();
    return { ...queryItems(m.items, params, withDefaults(m.taxonomy)), stale: !!m.stale };
}

async function fetchBody(id) {
    if (id.startsWith(DRAFT)) { // admin "Preview in editor": a template that is not saved on the server yet
        let raw = null; try { raw = sessionStorage.getItem(DRAFT_KEY + id); } catch { /* ignore */ }
        if (!raw) throw Object.assign(new Error('draft expired'), { status: 404 });
        return JSON.parse(raw);
    }
    needAPI();
    if (!API) return getJSON(`${BASE}templates/data/${id}.json`);
    const item = (await loadManifest()).items.find(t => t.id === id);
    if (!item) throw Object.assign(new Error('missing'), { status: 404 }); // deleted (or never existed)
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
        const r=await fetch(`${API}/templates/${encodeURIComponent(id)}/open`,{method:'POST',cache:'no-store',credentials:'omit',headers:{'Content-Type':'application/json','X-MotionStudio-Client':'editor-v2'},body:'{}',signal:controller.signal});
        if(!r.ok)throw Object.assign(Error(r.status===429?'Too many template opens. Wait a minute and retry.':'Could not open template.'),{status:r.status});
        return await r.json();
    } finally { clearTimeout(timer); }
}

const bodies = new Map(), ready = new Map();
if(typeof window!=='undefined')window.addEventListener('editminute:session-change',()=>{
 for(const id of bodies.keys())if(id.startsWith(DRAFT)){bodies.delete(id);ready.delete(id)}
});
/** Already-loaded body, or undefined — lets the editor render synchronously when reopening a template. */
export const peekTemplateBody = (id) => ready.get(id);
/** Full template (layers, keyframes…) — fetched only when the editor opens it. Rejects on 404 / invalid. */
export function getTemplateBody(id) {
    if (!/^[a-z0-9_-]{1,100}$/.test(id)) return Promise.reject(Object.assign(new Error('bad id'), { status: 404 }));
    if (!bodies.has(id)) {
        const pending=Promise.all([fetchBody(id), import('../editor/ops')]).then(([t,{validateTemplate}]) => {
            if(bodies.get(id)!==pending)throw Error("Template session changed");
            const bad = validateTemplate(t); if (bad) throw new Error(bad); ready.set(id,t); if(API&&ready.size>5){const oldest=ready.keys().next().value;ready.delete(oldest);bodies.delete(oldest);} return t;
        }).catch(e => { if(bodies.get(id)===pending)bodies.delete(id); throw e; });
        bodies.set(id,pending);
    }
    return bodies.get(id);
}

/** Admin only: forget the cached listing + bodies so the next page load shows the change straight away (visitors pick it up within REVALIDATE_MS). */
export function resetCatalog() { syncSheets();manifestP = null; forceNext=true; bodies.clear(); ready.clear(); idbDel('kv', MANIFEST_KEY); }

/** Admin only: hand an unsaved template to the editor. Open it at /editor/<id> (id must start with "draft-"). */
export function setDraftBody(id, tpl) {
    try { sessionStorage.setItem(DRAFT_KEY + id, JSON.stringify(tpl)); } catch { /* ignore */ }
    bodies.delete(id); ready.delete(id);
}
