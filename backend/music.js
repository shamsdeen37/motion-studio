// Music + sound-effect library. Files live in external storage (Cloudinary or any S3-compatible bucket, see storage.js); Postgres keeps only metadata and the file's public URL.
// Admins upload (so every track has a licence on record). Everyone logged in, and every visitor, can read the active tracks.
// Flow: admin asks for a signed upload -> browser sends the file straight to the storage provider (never through this server) -> admin registers it here with its "ref".
import { pool, slug, ID_RE } from './store.js';
import { storage, MAX_BYTES } from './storage.js';

export { storage };
const KINDS = ['music', 'sfx'];
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });

export async function ensureMusic() {
    await pool.query(`create table if not exists audio_library (
        id          text primary key check (id ~ '^[a-z0-9_-]{1,80}$'),
        name        text not null,
        kind        text not null default 'music' check (kind in ('music','sfx')),
        mood        text not null default '',
        tags        text[] not null default '{}',
        bpm         int,
        duration    double precision not null,
        storage     text not null,                 -- which provider holds the file (cloudinary | s3)
        ref         text not null unique,          -- the provider's id for it (Cloudinary public_id / bucket key)
        url         text not null,                 -- public URL, stored so a later provider switch does not break old tracks
        mime        text not null,
        size        int not null,
        license     text not null check (length(license) > 0),
        source_url  text not null default '',
        beats       jsonb not null default '[]',   -- beat times in seconds inside the file, found once at upload so the editor does not have to detect them
        active      boolean not null default true,
        created_by  int,
        created_at  timestamptz not null default now()
    )`);
}

const pub = (r, withBeats = false) => ({ id: r.id, name: r.name, kind: r.kind, mood: r.mood, tags: r.tags, bpm: r.bpm, duration: r.duration, size: r.size, url: r.url, license: r.license, active: r.active, ...(withBeats ? { beats: r.beats } : {}) });

let cache = null; // public list, cleared on every write
export async function list({ kind, mood, q } = {}, all = false) {
    if (!all && !cache) cache = (await pool.query('select * from audio_library where active order by kind, name')).rows;
    const rows = all ? (await pool.query('select * from audio_library order by kind, name')).rows : cache;
    const s = String(q ?? '').trim().toLowerCase();
    return rows.filter(r => (!kind || r.kind === kind) && (!mood || r.mood === mood) && (!s || r.name.toLowerCase().includes(s) || r.tags.some(t => t.includes(s)))).map(r => pub(r));
}
export async function getOne(id) {
    if (!ID_RE.test(id)) return null;
    const { rows } = await pool.query('select * from audio_library where id = $1 and active', [id]);
    return rows[0] ? pub(rows[0], true) : null;
}

/** { filename?, mime, size } -> what the browser needs to upload directly to the storage provider (see storage.js). */
export const signUpload = (b) => storage.sign({ mime: b?.mime, size: Number(b?.size) });

const num = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const tagsOf = (t) => (Array.isArray(t) ? t : String(t ?? '').split(',')).map(x => String(x).trim().toLowerCase().slice(0, 40)).filter(Boolean).slice(0, 15);

/** Registers a file that was already uploaded with uploadUrl(). */
export async function register(b, userId) {
    const ref = String(b.ref ?? '');
    if (!storage.validRef(ref)) throw bad('Invalid "ref". Upload the file first, then register the ref you were given.');
    const name = String(b.name ?? '').trim().slice(0, 120); if (!name) throw bad('"name" is required.');
    const kind = b.kind ?? 'music'; if (!KINDS.includes(kind)) throw bad('"kind" must be "music" or "sfx".');
    const license = String(b.license ?? '').trim().slice(0, 300); if (!license) throw bad('"license" is required (e.g. "CC0 - Pixabay", "Own work"). Every track needs one on record.');
    const duration = num(b.duration, 0.1, 900); if (duration === null) throw bad('"duration" (seconds) must be between 0.1 and 900.');
    const bpm = b.bpm == null || b.bpm === '' ? null : Math.round(num(b.bpm, 30, 300) ?? NaN); if (Number.isNaN(bpm)) throw bad('"bpm" must be 30–300.');
    const beats = Array.isArray(b.beats) ? b.beats : [];
    if (beats.length > 3000 || !beats.every((x, i) => Number.isFinite(x) && x >= 0 && x <= duration + 0.5 && (!i || x >= beats[i - 1]))) throw bad('"beats" must be up to 3000 ascending times in seconds inside the file.');
    const id = slug(b.id ?? name); if (!ID_RE.test(id)) throw bad('Could not make an id from the name. Use letters or digits.');
    const f = await storage.verify(ref); // the provider's own answer about the file
    if (!(f.size > 0 && f.size <= MAX_BYTES)) throw bad(`File is larger than ${MAX_BYTES / 1048576} MB.`, 422);
    try {
        const { rows } = await pool.query(`insert into audio_library (id, name, kind, mood, tags, bpm, duration, storage, ref, url, mime, size, license, source_url, beats, created_by)
            values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16) returning *`,
            [id, name, kind, slug(b.mood ?? '').slice(0, 30), tagsOf(b.tags), bpm, duration, storage.name, ref, f.url, f.mime, f.size, license, String(b.sourceUrl ?? '').slice(0, 300), JSON.stringify(beats), userId]);
        cache = null; return pub(rows[0], true);
    } catch (e) { if (e.code === '23505') throw bad(`A track with id "${id}" already exists. Change the name or send a different "id".`, 409); throw e; }
}

/** patch: { name?, kind?, mood?, tags?, bpm?, license?, sourceUrl?, active? }. Tracks are switched off, never deleted, so templates that use them keep working. */
export async function update(id, p) {
    const { rows } = await pool.query('select * from audio_library where id = $1', [id]);
    const c = rows[0]; if (!c) throw bad('Track not found.', 404);
    const n = {
        name: p.name !== undefined ? String(p.name).trim().slice(0, 120) : c.name, kind: p.kind ?? c.kind, mood: p.mood !== undefined ? slug(p.mood).slice(0, 30) : c.mood,
        tags: p.tags !== undefined ? tagsOf(p.tags) : c.tags, bpm: p.bpm !== undefined ? (p.bpm === null ? null : Math.round(num(p.bpm, 30, 300) ?? NaN)) : c.bpm,
        license: p.license !== undefined ? String(p.license).trim().slice(0, 300) : c.license, source_url: p.sourceUrl !== undefined ? String(p.sourceUrl).slice(0, 300) : c.source_url, active: p.active ?? c.active,
    };
    if (!n.name) throw bad('"name" cannot be empty.'); if (!KINDS.includes(n.kind)) throw bad('"kind" must be "music" or "sfx".');
    if (!n.license) throw bad('"license" cannot be empty.'); if (Number.isNaN(n.bpm)) throw bad('"bpm" must be 30–300.'); if (typeof n.active !== 'boolean') throw bad('"active" must be true or false.');
    const r = await pool.query('update audio_library set name=$2, kind=$3, mood=$4, tags=$5, bpm=$6, license=$7, source_url=$8, active=$9 where id=$1 returning *', [id, n.name, n.kind, n.mood, n.tags, n.bpm, n.license, n.source_url, n.active]);
    cache = null; return pub(r.rows[0]);
}

/** Template check: every "lib" id used by body.audio / body.audioClips must be an active library track. Returns an array of error strings. */
export async function missing(body) {
    const ids = [...new Set([body?.audio?.lib, ...(Array.isArray(body?.audioClips) ? body.audioClips : []).map(c => c?.lib)].filter(Boolean))];
    if (!ids.length) return [];
    const { rows } = await pool.query('select id from audio_library where id = any($1) and active', [ids]);
    const have = new Set(rows.map(r => r.id));
    return ids.filter(i => !have.has(i)).map(i => `Music track "${i}" is not in the library (or was switched off).`);
}
