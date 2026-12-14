import 'dotenv/config';
import pg from 'pg';

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 20_000 });
pool.on('error', (e) => console.error('pg pool error:', e.message));

/** Adds the review/approve column if the database predates it. Existing templates stay live ('approved'). Runs once at startup, so `npm run migrate` is not required for this. */
export async function ensureSchema() {
    await pool.query("alter table templates add column if not exists status text not null default 'approved'");
}

// ---------------------------------------------------------------- validation (mirrors the editor's schema + engine)
export const ID_RE = /^[a-z0-9_-]{1,80}$/;
const EASES = ['linear', 'easeIn', 'easeOut', 'easeInOut', 'punch', 'hold', 'back', 'bounce', 'elastic'];
const FX = ['flash', 'shake', 'rgb-split', 'glitch', 'whip', 'collapse', 'fade', 'textwall', 'vslice', 'spotlight'];
const TRACKS = {
    imageLayers: ['x', 'y', 'scale', 'rotation', 'opacity', 'blur', 'echo', 'bx', 'by', 'bw', 'bh'],
    textLayers: ['mx', 'my', 'scale', 'rot', 'opacity'],
    lineLayers: ['head', 'tail', 'opacity'],
    stickerLayers: ['mx', 'my', 'scale', 'rotation', 'opacity', 'arrow', 'heart'],
    shapeLayers: ['mx', 'my', 'scale', 'sx', 'sy', 'rot', 'opacity'],
};
const SHAPES = ['rect', 'circle', 'triangle', 'diamond', 'star'];
const BG_TYPES = ['solid', 'linear', 'radial'];
const MAX_BODY = 400_000; // bytes of JSON per template

/** Hard problems -> errors (template is rejected). Cosmetic problems -> warnings (template is saved). */
export function lint(b) {
    const errors = [], warnings = [];
    for (const k of ['width', 'height', 'duration', 'fps']) if (!(b[k] > 0)) errors.push(`Missing or invalid "${k}".`);
    for (const k of ['imageLayers', 'textLayers', 'effects']) if (!Array.isArray(b[k])) errors.push(`"${k}" must be an array.`);
    if (errors.length) return { errors, warnings };
    if (!Number.isInteger(b.requiredImages) || b.requiredImages < 1) errors.push('"requiredImages" must be an integer ≥ 1.');
    const slots = (b.requiredImages ?? 0) + (b.cutouts ?? 0), D = b.duration;

    const keys = (where, k, v) => {
        if (!Array.isArray(v)) return errors.push(`${where}.${k} must be an array of {t,v} keyframes.`);
        let last = -Infinity;
        for (const x of v) {
            if (typeof x?.t !== 'number' || !Number.isFinite(x.v)) return errors.push(`${where}.${k}: every keyframe needs numeric "t" and "v".`);
            if (x.t < last) return errors.push(`${where}.${k}: keyframes must be sorted by t.`);
            if (x.ease && !EASES.includes(x.ease)) errors.push(`${where}.${k}: unknown ease "${x.ease}".`);
            last = x.t;
        }
    };
    const used = new Set();
    for (const list of Object.keys(TRACKS)) {
        if (b[list] !== undefined && !Array.isArray(b[list])) { errors.push(`"${list}" must be an array.`); continue; }
        (b[list] ?? []).forEach((l, i) => {
            const w = `${list}[${i}]`;
            if (!(l.start >= 0) || !(l.end > l.start)) errors.push(`${w}: need 0 ≤ start < end.`);
            else if (l.end > D + 0.01) errors.push(`${w}: end ${l.end} is after duration ${D}.`);
            for (const k of TRACKS[list]) if (l[k] !== undefined) keys(w, k, l[k]);
            if (list === 'imageLayers') {
                for (const [k, s] of [['slot', l.slot], ['fallback', l.fallback]]) if ((s !== undefined || k === 'slot') && !(Number.isInteger(s) && s >= 0 && s < slots)) errors.push(`${w}: "${k}" must be an integer in 0…${slots - 1}.`);
                used.add(l.slot); if (l.fallback !== undefined) used.add(l.fallback);
            }
            if (list === 'textLayers') {
                if (typeof l.text !== 'string' || !l.text.trim()) errors.push(`${w}: "text" is empty.`);
                if (!(l.size > 0)) errors.push(`${w}: "size" must be > 0.`);
                if (typeof l.y !== 'number') errors.push(`${w}: "y" (pixels) is required.`);
            }
            if (list === 'shapeLayers') {
                if (!SHAPES.includes(l.shape ?? 'rect')) errors.push(`${w}: unknown shape "${l.shape}" (use ${SHAPES.join(', ')}).`);
                if (!(l.w > 0) || !(l.h > 0)) errors.push(`${w}: "w" and "h" (pixels) must be > 0.`);
                if (typeof l.x !== 'number' || typeof l.y !== 'number') errors.push(`${w}: "x" and "y" (pixels) are required.`);
            }
            if (list === 'lineLayers' && !(Array.isArray(l.path) && l.path.length === 3 && l.path.every(p => Array.isArray(p) && p.length === 2))) errors.push(`${w}: "path" must be 3 points [[x,y],[x,y],[x,y]].`);
        });
    }
    (b.effects).forEach((e, i) => {
        const w = `effects[${i}]`;
        if (!FX.includes(e.type)) errors.push(`${w}: unknown type "${e.type}".`);
        if (!(e.duration > 0)) errors.push(`${w}: "duration" must be > 0.`);
        if (e.trigger === 'beat') { if (!Array.isArray(b.beats) || !b.beats.length) errors.push(`${w}: trigger "beat" needs a non-empty top-level "beats" array.`); }
        else if (!(e.start >= 0)) errors.push(`${w}: "start" is required (or use trigger "beat").`);
        else if (e.start + e.duration > D + 0.01) warnings.push(`${w}: runs past the end of the video.`);
    });
    for (const k of ['z', 'x', 'y']) if (b.scene?.[k] !== undefined) keys('scene', k, b.scene[k]);
    if (b.background !== undefined && !BG_TYPES.includes(b.background?.type ?? 'radial')) errors.push(`background.type must be one of ${BG_TYPES.join(', ')}.`);
    for (let s = 0; s < b.requiredImages; s++) if (!used.has(s)) warnings.push(`Photo slot ${s} is never used by an image layer.`);
    return { errors, warnings };
}

// ---------------------------------------------------------------- normalise one template -> DB row
export const slug = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80);
const tagsOf = (t) => (Array.isArray(t) ? t : String(t ?? '').split(',')).map(x => String(x).trim().toLowerCase()).filter(Boolean).map(x => x.slice(0, 40)).slice(0, 15);

/** input: { body?, meta? }. existing (for edits): { id, body, meta }. Returns { id, row, body, warnings } or { errors }. */
export function build({ body, meta }, existing) {
    const b = body ?? existing?.body;
    if (!b || typeof b !== 'object' || Array.isArray(b)) return { errors: ['Not a JSON object.'] };
    const id = existing?.id ?? slug(b.id ?? b.name);
    if (!ID_RE.test(id)) return { errors: ['Template needs an "id" (a-z, 0-9, _ or -) — or an English "name" to derive it from.'] };
    const { errors, warnings } = lint(b);
    if (errors.length) return { errors };
    const m = { ...(existing?.meta ?? {}), ...(meta ?? {}) };
    const category = slug(m.category ?? b.category ?? 'general') || 'general';
    const clean = { ...b, id, category };
    if (JSON.stringify(clean).length > MAX_BODY) return { errors: [`Template JSON is larger than ${MAX_BODY / 1000} KB — move big assets out of it.`] };
    const lang = /^[a-z]{2,3}$/.test(m.lang) ? m.lang : 'en';
    return {
        id, body: clean, warnings,
        row: {
            id, name: String(b.name ?? id).slice(0, 120), category, festival: m.festival ? slug(m.festival) : null, lang,
            tags: tagsOf(m.tags), hook: String(m.hook ?? '').slice(0, 80), thumb: String(m.thumb ?? '').slice(0, 300),
            duration: b.duration, width: b.width, height: b.height, required_images: b.requiredImages,
            featured: !!m.featured, added: /^\d{4}-\d{2}-\d{2}$/.test(m.added) ? m.added : null,
        },
    };
}

// ---------------------------------------------------------------- reads (manifest cached in memory)
const LIST_SQL = `select id, name, category, festival, lang, tags, hook, thumb, duration, width, height,
    required_images as "requiredImages", featured, status, to_char(added, 'YYYY-MM-DD') as added,
    floor(extract(epoch from updated_at) * 1000)::float8 as v
  from templates order by added desc, id`;

// How long this server trusts its cached manifest before re-checking the version row. Every write on THIS instance clears the cache
// itself, so on a single Render instance a long TTL is safe and lets Neon sleep between visits. Lower it only if you run 2+ instances.
const VERSION_TTL = Number(process.env.MANIFEST_TTL_MS) || 10 * 60_000;
let cache = null, inflight = null;

async function build_manifest() {
    const [list, tax, st] = await Promise.all([pool.query(LIST_SQL), pool.query('select data from taxonomy where id = 1'), pool.query('select version from catalog_state where id = 1')]);
    return { version: Number(st.rows[0].version), taxonomy: tax.rows[0]?.data ?? { languages: [], categories: [], festivals: [] }, items: list.rows, t: Date.now() };
}

/** { version, taxonomy, items }. At most one tiny version query per minute while the cache is warm. */
export async function getManifest(fresh = false) {
    if (!fresh && cache && Date.now() - cache.t < VERSION_TTL) return cache;
    if (inflight) return inflight;
    inflight = (async () => {
        try {
            if (!fresh && cache) {
                const { rows } = await pool.query('select version from catalog_state where id = 1');
                if (Number(rows[0].version) === cache.version) { cache.t = Date.now(); return cache; }
            }
            return (cache = await build_manifest());
        } finally { inflight = null; }
    })();
    return inflight;
}

const bodies = new Map(); // tiny LRU of template bodies
/** Public read: only APPROVED templates. Anything still in review is invisible here (admins use getOne). */
export async function getBody(id) {
    if (!ID_RE.test(id)) return null;
    if (bodies.has(id)) { const v = bodies.get(id); bodies.delete(id); bodies.set(id, v); return v; }
    const { rows } = await pool.query("select body from templates where id = $1 and status = 'approved'", [id]);
    if (!rows[0]) return null;
    bodies.set(id, rows[0].body);
    if (bodies.size > 100) bodies.delete(bodies.keys().next().value);
    return rows[0].body;
}

export async function getOne(id) {
    if (!ID_RE.test(id)) return null;
    const { rows } = await pool.query('select * from templates where id = $1', [id]);
    const r = rows[0];
    return r && { id: r.id, status: r.status, body: r.body, meta: { category: r.category, festival: r.festival, lang: r.lang, tags: r.tags, hook: r.hook, thumb: r.thumb, featured: r.featured } };
}

// ---------------------------------------------------------------- writes (each bumps the version the browsers check)
const UPSERT = `insert into templates (id, name, category, festival, lang, tags, hook, thumb, duration, width, height, required_images, featured, added, body, status)
  values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, coalesce($14::date, current_date), $15::jsonb, $16::text)
  on conflict (id) do update set name=excluded.name, category=excluded.category, festival=excluded.festival, lang=excluded.lang, tags=excluded.tags,
    hook=excluded.hook, thumb=excluded.thumb, duration=excluded.duration, width=excluded.width, height=excluded.height,
    required_images=excluded.required_images, featured=excluded.featured, added=case when $14::date is null then templates.added else $14::date end,
    body=excluded.body, updated_at=now(),
    status = case when $16::text = 'approved' then 'approved' else templates.status end`; // new rows get $16; an existing live template stays live when re-uploaded

const touch = () => { cache = null; bodies.clear(); };
async function tx(fn) {
    const c = await pool.connect();
    try { await c.query('begin'); const out = await fn(c); await c.query('update catalog_state set version = version + 1 where id = 1'); await c.query('commit'); touch(); return out; }
    catch (e) { await c.query('rollback').catch(() => { }); throw e; }
    finally { c.release(); }
}

/** items: results of build(). status: 'review' (default: hidden until approved) or 'approved'. Returns the ids that already existed (i.e. were replaced). */
export const saveTemplates = (items, status = 'review') => tx(async (c) => {
    const { rows } = await c.query('select id from templates where id = any($1)', [items.map(i => i.id)]);
    for (const { row: r, body } of items)
        await c.query(UPSERT, [r.id, r.name, r.category, r.festival, r.lang, r.tags, r.hook, r.thumb, r.duration, r.width, r.height, r.required_images, r.featured, r.added, JSON.stringify(body), status]);
    return new Set(rows.map(r => r.id));
});
/** Approve (publish to visitors) or send back to review (hide from visitors). Returns the ids that changed. */
export const setStatus = (ids, status) => tx(async (c) => (await c.query('update templates set status = $2, updated_at = now() where id = any($1) and status <> $2 returning id', [ids, status])).rows.map(r => r.id));
export const deleteTemplate = (id) => tx(async (c) => (await c.query('delete from templates where id = $1', [id])).rowCount);
export const saveTaxonomy = (data) => tx((c) => c.query('insert into taxonomy (id, data) values (1, $1::jsonb) on conflict (id) do update set data = excluded.data', [JSON.stringify(data)]));
