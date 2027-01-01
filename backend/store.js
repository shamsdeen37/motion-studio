import 'dotenv/config';
import pg from 'pg';

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5, statement_timeout: 15000, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 20_000 });
pool.on('error', (e) => console.error('pg pool error:', e.code||e.name));

/** Adds the review/approve column if the database predates it. Existing templates stay live ('approved'). Runs once at startup, so `npm run migrate` is not required for this. */
export async function ensureSchema() {
    await pool.query('create table if not exists template_views (template_id text not null, visitor text not null, day date not null default current_date, views int not null default 1, primary key (template_id, visitor, day))');
    await pool.query("alter table templates add column if not exists status text not null default 'approved'");
    await pool.query('alter table templates add column if not exists review_note text'); // why an admin sent it back
    await pool.query('alter table templates add column if not exists created_by int'); // users.id of the author (null = imported / legacy)

    await pool.query(`do $$ begin
      if not exists(select 1 from pg_constraint where conname='templates_status_check' and conrelid='templates'::regclass) then
        alter table templates add constraint templates_status_check check (status in ('draft','review','approved'));
      end if; end $$`);
}

// ---------------------------------------------------------------- validation (mirrors the editor's schema + engine)
export const ID_RE = /^[a-z0-9_-]{1,80}$/;
const EASES = ['linear', 'easeIn', 'easeOut', 'easeInOut', 'punch', 'hold', 'back', 'bounce', 'elastic'];
const FX = ['flash', 'shake', 'rgb-split', 'glitch', 'whip', 'collapse', 'fade', 'textwall', 'vslice', 'spotlight', 'zoom', 'blur', 'pixelate', 'scanlines', 'letterbox', 'tint',
    // effects pack (must match engine/effects.js + animation.js)
    'spin', 'swing', 'bounce', 'heartbeat', 'drift', 'flip', 'mirror', 'wave', 'zoomblur', 'motionblur', 'vhs', 'chroma', 'filter', 'glow', 'leak', 'strobe', 'flicker', 'hslice', 'iris', 'curtain', 'sparkle', 'confetti', 'filmgrain', 'vignette'];
const CURVES = ['decay', 'attack', 'pulse', 'bell', 'hold', 'flat'];
const BLENDS = ['source-over', 'screen', 'lighter', 'overlay', 'multiply', 'soft-light', 'hard-light', 'color-dodge', 'difference', 'color', 'hue', 'saturation', 'luminosity', 'exclusion', 'lighten', 'darken'];
const FX_NUM = { intensity: [0, 10], amount: [-5, 500], rotate: [0, 45], shift: [0, 1000], slices: [1, 40], maxHeight: [1, 1000], count: [1, 200], size: [0.001, 2000], gap: [2, 50], alpha: [0, 1], bar: [0, 0.5], softness: [0.5, 10], radius: [0, 3], x: [-1, 2], y: [-1, 2], angle: [-360, 360], dy: [-1000, 1000], travel: [0, 10], blur: [0, 200], turns: [0, 10], cycles: [0.5, 20], pan: [-1, 1], hue: [0, 360], inner: [0, 2], rate: [1, 30], length: [0.02, 3], speed: [0, 20], seed: [0, 1000], cover: [0.1, 1] };
const Z_LIMIT = 100_000;
const TRACKS = {
    imageLayers: ['x', 'y', 'scale', 'rotation', 'opacity', 'blur', 'echo', 'bx', 'by', 'bw', 'bh'],
    textLayers: ['mx', 'my', 'scale', 'rot', 'opacity'],
    lineLayers: ['head', 'tail', 'opacity'],
    stickerLayers: ['mx', 'my', 'scale', 'rotation', 'opacity', 'arrow', 'heart'],
    shapeLayers: ['mx', 'my', 'scale', 'sx', 'sy', 'rot', 'opacity'],
};
const SHAPES = ['rect', 'circle', 'triangle', 'diamond', 'star'];
const BG_TYPES = ['solid', 'linear', 'radial'];

/** Hard problems -> errors (template is rejected). Cosmetic problems -> warnings (template is saved). */
export function lint(b) {
    const errors = [], warnings = [];
    for (const k of ['width', 'height', 'duration', 'fps']) if (!(b[k] > 0)) errors.push(`Missing or invalid "${k}".`);
    for (const k of ['imageLayers', 'textLayers', 'effects']) if (!Array.isArray(b[k])) errors.push(`"${k}" must be an array.`);
    if (errors.length) return { errors, warnings };
    if (!Number.isInteger(b.requiredImages) || b.requiredImages < 1) errors.push('"requiredImages" must be an integer ≥ 1.');
    if(![b.width,b.height].every(n=>Number.isInteger(n)&&n>0&&n<=8192)||!Number.isFinite(b.duration)||b.duration>36000||!Number.isFinite(b.fps)||b.fps>120||!Number.isInteger(b.requiredImages)||b.requiredImages>500||!Number.isInteger(b.cutouts??0)||(b.cutouts??0)<0||(b.cutouts??0)>500)return {errors:['Unsupported canvas, duration, frame rate or slot count.'],warnings};
    for(const k of [...Object.keys(TRACKS),'effects'])if(b[k]!==undefined&&(!Array.isArray(b[k])||b[k].length>5000||b[k].some(v=>!v||typeof v!=='object'||Array.isArray(v))))return {errors:['Invalid or oversized '+k],warnings};
    const slots = (b.requiredImages ?? 0) + (b.cutouts ?? 0), D = b.duration;

    const keys = (where, k, v) => {
        if (!Array.isArray(v)) return errors.push(`${where}.${k} must be an array of {t,v} keyframes.`);
        let last = -Infinity;
        for (const x of v) {
            if (!Number.isFinite(x?.t) || !Number.isFinite(x?.v)) return errors.push(`${where}.${k}: every keyframe needs numeric "t" and "v".`);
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
            if (l.z !== undefined && !(Number.isFinite(l.z) && Math.abs(l.z) <= Z_LIMIT)) errors.push(`${w}: "z" (layer order) must be a number between -${Z_LIMIT} and ${Z_LIMIT}.`);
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
            if (list === 'lineLayers' && !(Array.isArray(l.path) && l.path.length >= 2 && l.path.every(p => Array.isArray(p) && p.length === 2))) errors.push(`${w}: "path" needs at least 2 points, each [x,y].`);
        });
    }
    (b.stickerLayers ?? []).forEach((l, i) => { // image stickers (e.g. cupid) live inside the template: no photo slot, no upload for the visitor
        if (l.kind !== 'image') return;
        if (typeof l.src !== 'string' || !(/^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(l.src) || /^https:\/\/\S+$/.test(l.src))) errors.push(`stickerLayers[${i}]: image sticker needs "src" (a PNG/WebP data: URI or an https URL).`);
        if (!(l.size > 0)) errors.push(`stickerLayers[${i}]: image sticker needs "size" (width in pixels).`);
    });
    (b.effects).forEach((e, i) => {
        const w = `effects[${i}]`;
        if (!FX.includes(e.type)) errors.push(`${w}: unknown type "${e.type}".`);
        if (!(e.duration > 0)) errors.push(`${w}: "duration" must be > 0.`);
        if (e.curve !== undefined && !CURVES.includes(e.curve)) errors.push(`${w}: unknown curve "${e.curve}" (use ${CURVES.join(', ')}).`);
        if (e.blend !== undefined && !BLENDS.includes(e.blend)) errors.push(`${w}: unknown blend "${e.blend}".`);
        for (const k of Object.keys(FX_NUM)) if (e[k] !== undefined && !(k === 'cover' && e.type !== 'curtain' && typeof e[k] === 'boolean') && !Number.isFinite(e[k])) errors.push(`${w}: "${k}" must be a number.`); // no range limits, only a real number (or the true/false cover flag on camera effects)
        if (e.trigger === 'beat') { if (!Array.isArray(b.beats) || !b.beats.length) errors.push(`${w}: trigger "beat" needs a non-empty top-level "beats" array.`); }
        else if (!(e.start >= 0)) errors.push(`${w}: "start" is required (or use trigger "beat").`);
        else if (e.start + e.duration > D + 0.01) warnings.push(`${w}: runs past the end of the video.`);
    });
    for (const k of ['z', 'x', 'y', 'r']) if (b.scene?.[k] !== undefined) keys('scene', k, b.scene[k]);
    if (b.background !== undefined && !BG_TYPES.includes(b.background?.type ?? 'radial')) errors.push(`background.type must be one of ${BG_TYPES.join(', ')}.`);
    for (let s = 0; s < b.requiredImages; s++) if (!used.has(s)) warnings.push(`Photo slot ${s} is never used by an image layer.`);
    const seen = new Set();
    for (const list of Object.keys(TRACKS)) for (const l of b[list] ?? []) if (l.id) { if (seen.has(l.id)) warnings.push(`Layer id "${l.id}" is used more than once.`); seen.add(l.id); }
    return { errors, warnings };
}

// ---------------------------------------------------------------- start a template from scratch
export const FORMATS = { vertical: [1080, 1920], horizontal: [1920, 1080], square: [1080, 1080] };
/**
 * A valid, empty-but-working template for the admin to start from: one photo layer per slot (each with a punch-in), a title text,
 * a background, and no effects. Layer order is explicit (z), so text/lines/shapes can be moved in front of or behind the photos.
 * opts: { name, format: vertical|horizontal|square, width?, height?, duration?, fps?, photos? }
 */
export function blank(opts = {}) {
    const [fw, fh] = Object.hasOwn(FORMATS, opts.format) ? FORMATS[opts.format] : FORMATS.vertical;
    const num = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
    const width = Math.round(num(opts.width, fw, 120, 4000)), height = Math.round(num(opts.height, fh, 120, 4000));
    const duration = num(opts.duration, 8, 1, 36000), fps = Math.round(num(opts.fps, 30, 12, 60)), photos = Math.round(num(opts.photos, 3, 1, 500));
    const name = String(opts.name ?? '').trim().slice(0,160) || 'New template';
    const r = (n) => +n.toFixed(3), seg = duration / photos;
    return {
        id: slug(name) || 'new_template', name, width, height, duration: r(duration), fps, requiredImages: photos, beats: [],
        background: { type: 'linear', from: '#1e1b4b', to: '#8B5CF6', angle: 180 }, vignette: 0.4, grain: 0,
        imageLayers: Array.from({ length: photos }, (_, i) => ({
            id: `photo_${i + 1}`, slot: i, start: r(i * seg), end: r((i + 1) * seg), fit: 'cover', z: i,
            scale: [{ t: 0, v: 1.15 }, { t: 0.4, v: 1, ease: 'punch' }],
        })),
        textLayers: [{ id: 'title', text: 'YOUR TITLE', start: 0, end: r(Math.min(duration, 3)), x: width / 2, y: Math.round(height * 0.82), size: Math.round(height * 0.07), fill: '#ffffff', stroke: '#000000', strokeW: 8, weight: 900, z: 100,
            scale: [{ t: 0, v: 0 }, { t: 0.18, v: 1.15, ease: 'easeOut' }, { t: 0.32, v: 1, ease: 'easeInOut' }] }],
        lineLayers: [], stickerLayers: [], shapeLayers: [], effects: [],
    };
}

// ---------------------------------------------------------------- normalise one template -> DB row
export const slug = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80);
const tagsOf = (t) => (Array.isArray(t) ? t : String(t ?? '').split(',')).slice(0,50).map(x => String(x).trim().toLowerCase().slice(0,80)).filter(Boolean);

/** input: { body?, meta? }. existing (for edits): { id, body, meta }. Returns { id, row, body, warnings } or { errors }. */
export function build({ body, meta }, existing) {
    const b = body ?? existing?.body;
    if (b && typeof b==='object') {
      const todo=[[b,0]];let nodes=0;while(todo.length){const [v,d]=todo.pop();if(++nodes>300000||d>30)return {errors:['Template exceeds safe complexity limits.']};if(v&&typeof v==='object'){for(const [k,x] of Object.entries(v)){if(['__proto__','constructor','prototype'].includes(k))return {errors:['Unsupported property in template.']};todo.push([x,d+1]);}}else if(typeof v==='number'&&!Number.isFinite(v))return {errors:['Non-finite value in template.']};}
    }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return { errors: ['Not a JSON object.'] };
    const id = existing?.id ?? slug(b.id ?? b.name);
    if (!ID_RE.test(id)) return { errors: ['Template needs an "id" (a-z, 0-9, _ or -) — or an English "name" to derive it from.'] };
    const { errors, warnings } = lint(b);
    if (errors.length) return { errors };
    const m = { ...(existing?.meta ?? {}), ...(meta ?? {}) };
    const category = slug(m.category ?? b.category ?? 'general') || 'general';
    const clean = { ...b, id, category };
    const lang = /^[a-z]{2,3}$/.test(m.lang) ? m.lang : 'en';
    return {
        id, body: clean, warnings,
        row: {
            id, name: String(b.name ?? id), category, festival: m.festival ? slug(m.festival) : null, lang,
            tags: tagsOf(m.tags), hook: String(m.hook ?? ''), thumb: String(m.thumb ?? ''),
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


/** Public read: only APPROVED templates. Anything still in review is invisible here (admins use getOne). */
export async function getBody(id) {
    if (!ID_RE.test(id)) return null;

    const { rows } = await pool.query("select body from templates where id = $1 and status = 'approved'", [id]);
    if (!rows[0]) return null;


    return rows[0].body;
}

export async function getOne(id, owner) {
    if (owner !== null && !Number.isInteger(owner)) return null;
    if (!ID_RE.test(id)) return null;
    const { rows } = await pool.query('select t.*, floor(extract(epoch from t.updated_at)*1000)::float8 as version_ms, u.display_name as author from templates t left join users u on u.id = t.created_by where t.id = $1 and ($2::int is null or t.created_by = $2)', [id, owner]);
    const r = rows[0];
    return r && { v:r.version_ms, id: r.id, status: r.status, createdBy: r.created_by, createdByName: r.author, body: r.body, meta: { category: r.category, festival: r.festival, lang: r.lang, tags: r.tags, hook: r.hook, thumb: r.thumb, featured: r.featured } };
}

export async function storageUsage() {
    const {rows:[usage]} = await pool.query(`select pg_database_size(current_database())::float8 as bytes,
        pg_total_relation_size('templates'::regclass)::float8 as "templateBytes"`);
    const budget = Number(process.env.MS_DATABASE_BUDGET_MB);
    return {...usage, budget: Number.isFinite(budget) && budget > 0 ? budget * 1000000 : null};
}

/** Admin/creator listing (never cached, never public). userId = only that creator's templates; null = everything, with the author's name. */
export async function listForAdmin(userId = null) {
    const { rows } = await pool.query(`select t.id, t.name, t.category, t.festival, t.lang, t.tags, t.hook, t.thumb, t.duration, t.width, t.height,
        t.required_images as "requiredImages", t.featured, t.status, to_char(t.added, 'YYYY-MM-DD') as added,
        floor(extract(epoch from t.updated_at) * 1000)::float8 as v, t.created_by as "createdBy", u.display_name as "createdByName", t.review_note as "reviewNote", t.body->'reel' as reel,
        coalesce(jsonb_typeof(t.body->'audio') = 'object' and t.body->'audio' <> '{}'::jsonb,false)
          or exists(select 1 from jsonb_array_elements(case when jsonb_typeof(t.body->'audioClips')='array'
            then t.body->'audioClips' else '[]'::jsonb end) c where coalesce(nullif(c->>'src',''),nullif(c->>'lib',''),nullif(c->>'name','')) is not null) as "hasSound",
        array(select distinct substr(clip->>'src',5) from jsonb_array_elements(case when jsonb_typeof(t.body->'audioClips')='array' then t.body->'audioClips' else '[]'::jsonb end) clip where left(clip->>'src',4)='lib:') as "songIds",
        (select substr(clip->>'src',5) from jsonb_array_elements(case when jsonb_typeof(t.body->'audioClips')='array' then t.body->'audioClips' else '[]'::jsonb end) clip where left(clip->>'src',4)='lib:' and left(clip->>'id',5)='music' limit 1) as "mainSongId",
        coalesce(v.week,0)::int as week, coalesce(v.prior,0)::int as prior
      from templates t left join users u on u.id = t.created_by
      left join (select template_id, sum(views) filter(where day > current_date-7) as week,
        sum(views) filter(where day <= current_date-7) as prior from template_views
        where day > current_date-14 group by template_id) v on v.template_id=t.id
      where ($1::int is null or t.created_by = $1) order by t.updated_at desc`, [userId]);
    return rows;
}

/** Cheap ownership/status lookup for many ids: Map id -> { status, createdBy }. */
export async function getInfo(ids) {
    const { rows } = await pool.query('select id, status, created_by as "createdBy" from templates where id = any($1)', [ids]);
    return new Map(rows.map(r => [r.id, r]));
}

// ---------------------------------------------------------------- writes (each bumps the version the browsers check)
const UPSERT = `insert into templates (id, name, category, festival, lang, tags, hook, thumb, duration, width, height, required_images, featured, added, body, status, created_by)
  values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, coalesce($14::date, current_date), $15::jsonb, $16::text, $17::int)
  on conflict (id) do update set name=excluded.name, category=excluded.category, festival=excluded.festival, lang=excluded.lang, tags=excluded.tags,
    hook=excluded.hook, thumb=excluded.thumb, duration=excluded.duration, width=excluded.width, height=excluded.height,
    required_images=excluded.required_images, featured=excluded.featured, added=case when $14::date is null then templates.added else $14::date end,
    body=excluded.body, updated_at=now(),
    status = case when $16::text = 'approved' then 'approved' else templates.status end`; // new rows get $16 + author $17; an existing row keeps its author and its status (unless $16 is 'approved')

const touch = () => { cache = null; };
async function tx(fn) {
    const c = await pool.connect();
    try { await c.query('begin'); const out = await fn(c); await c.query('update catalog_state set version = version + 1 where id = 1'); await c.query('commit'); touch(); return out; }
    catch (e) { await c.query('rollback').catch(() => { }); throw e; }
    finally { c.release(); }
}

/** items: results of build(). status: 'draft' | 'review' (default) | 'approved' (applies to NEW rows). userId = author of new rows. Returns the ids that already existed (i.e. were replaced). */
export const saveTemplates = (items, status = 'review', userId = null, ownDraftOnly = false, expectedVersion) => tx(async (c) => {
    if(expectedVersion!==undefined){
        if(items.length!==1||!Number.isSafeInteger(expectedVersion))throw Object.assign(Error('Invalid template revision'),{status:400});
        const locked=await c.query('select id from templates where id=$1 and floor(extract(epoch from updated_at)*1000)=$2::numeric for update',[items[0].row.id,expectedVersion]);
        if(!locked.rowCount)throw Object.assign(Error('Template changed. Refresh your library.'),{status:409});
    }
    const { rows } = await c.query('select id from templates where id = any($1)', [items.map(i => i.id)]);
    for (const { row: r, body } of items) {
        const sql=ownDraftOnly ? UPSERT+" where templates.created_by=$17 and templates.status='draft'" : UPSERT;
        const result=await c.query(sql, [r.id, r.name, r.category, r.festival, r.lang, r.tags, r.hook, r.thumb, r.duration, r.width, r.height, r.required_images, r.featured, r.added, JSON.stringify(body), status, userId]);
        if(!result.rowCount)throw Object.assign(Error('Template changed. Refresh the catalog.'),{status:409});
    }
    return new Set(rows.map(r => r.id));
});
/** Approve (publish to visitors) or send back to review (hide from visitors). Returns the ids that changed. */
export const setStatus = (ids,status,note=null,owner=null)=>tx(async c=>{
    const {rows}=await c.query("update templates set status=$2,review_note=$3,updated_at=now() where id=any($1) and status<>$2 and ($4::int is null or (created_by=$4 and status<>'approved' and $2<>'approved')) returning id",[ids,status,note,owner]);
    if(owner!==null){
        const check=await c.query("select id from templates where id=any($1) and created_by=$2 and status=$3 for update",[ids,owner,status]);
        if(check.rowCount!==new Set(ids).size)throw Object.assign(Error('Template changed. Refresh the catalog.'),{status:409});
    }
    return rows.map(r=>r.id);
});
export const deleteTemplate=(id,owner=null)=>tx(async c=>{
    const result=await c.query("delete from templates where id=$1 and ($2::int is null or (created_by=$2 and status<>'approved'))",[id,owner]);
    if(!result.rowCount)throw Object.assign(Error('Template changed. Refresh the catalog.'),{status:409});
    return result.rowCount;
});
export const saveTaxonomy = (data) => tx((c) => c.query('insert into taxonomy (id, data) values (1, $1::jsonb) on conflict (id) do update set data = excluded.data', [JSON.stringify(data)]));
export { tx as catalogTransaction };
