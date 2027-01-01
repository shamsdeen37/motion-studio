import {assignments,prepareAssignments} from './assignments.js';
import {prepareReports,reports} from './reports.js';
import {cloudArchive} from './preview/cloud.mjs';
import {previewArchive} from './preview/archive.mjs';
import {installPreviews} from './preview/route.mjs';
import 'dotenv/config';
import crypto from 'node:crypto';
import {isMp3, mapBatch} from './uploadPolicy.mjs';
import {origins, throttle, concurrency, editorRequest} from './policy.js';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import * as S from './store.js';
import * as U from './users.js';
import * as M from './music.js';
import { hold, pendingRoutes } from './musicPending.js';

const { DATABASE_URL, ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_SECRET, CORS_ORIGIN, PORT = 8787 } = process.env;
if (!DATABASE_URL || !ADMIN_SECRET) { console.error('Set DATABASE_URL and ADMIN_SECRET (see .env.example). ADMIN_PASSWORD is needed once, to create the first admin.'); process.exit(1); }

const app = express();
const production=process.env.NODE_ENV==='production';
if(ADMIN_SECRET.length<32)throw Error('ADMIN_SECRET must be at least 32 characters');
const trusted=origins(CORS_ORIGIN,production);
app.disable('x-powered-by');
app.set('etag',false);
app.set('query parser','simple');
app.set('trust proxy',process.env.RENDER==='true'||process.env.TRUST_PROXY==='1'?1:false);
app.use((req,res,next)=>{
 res.set({'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'X-Frame-Options':'DENY','X-Robots-Tag':'noindex, nofollow','Permissions-Policy':'camera=(), microphone=(), geolocation=()'});
 res.vary('Origin');
 if(req.headers.origin&&!trusted.has(req.headers.origin))return res.status(403).json({error:'Origin not allowed.'});
 next();
});
app.use(cors({origin:[...trusted],maxAge:600}));
app.use(compression());
app.use('/api',throttle(240,60000));
app.use('/api/admin',throttle(90,60000));
app.use('/api/templates/manifest',throttle(30,60000));
app.use('/api/admin/login',throttle(20,60000));
app.post('/api/templates/:id/view',throttle(60,60000));
const small=express.json({limit:'16kb'}),large=express.json({limit:'16mb',inflate:false});
const writeRate=throttle(60,60000,{keyFor:req=>req.user.id});
const writeSlots=concurrency(3);
const parseLarge=(req,res,next)=>writeRate(req,res,()=>writeSlots(req,res,()=>large(req,res,next)));
const h = (fn) => (req, res, next) => fn(req, res).catch(next);

// ---------------------------------------------------------------- accounts: admin + creator (stored in the database, see users.js)
// Token = base64url({u: userId, exp}) + '.' + HMAC. The role is NOT trusted from the token: it is read from the database
// on each authenticated request, including the session version check.
const hmac = (s) => crypto.createHmac('sha256', ADMIN_SECRET).update(s).digest('hex');
const same = (a, b) => { const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest(); return crypto.timingSafeEqual(x, y); };
const TOKEN_MS = 12 * 3600_000;
const mint = (u) => { const exp = Date.now() + TOKEN_MS, p = Buffer.from(JSON.stringify({ u: u.id, v:u.session_version, exp })).toString('base64url'); return { token: `${p}.${hmac(p)}`, expires: exp }; };
const readToken = (t = '') => {
    if(typeof t!=='string'||t.length>1024||t.split('.').length!==2)return null;
    const [p, sig] = t.split('.');
    if (!p || !sig || !same(sig, hmac(p))) return null;
    try { const o = JSON.parse(Buffer.from(p, 'base64url').toString()); return Number.isInteger(o.u) && Date.now() < o.exp ? o : null; } catch { return null; }
};
/** Any logged-in account (admin or creator). Sets req.user = { id, username, displayName, role }. */
const auth = async (req, res, next) => {
    try {
        if(req.user)return next();
        const credential = /^Bearer +([^\s]+)$/i.exec(req.headers.authorization ?? '');
        const tok = credential && readToken(credential[1]);
        const user = tok && await U.getActive(tok.u,tok.v);
        if (!user) return res.status(401).json({ error: 'Not logged in.' });
        req.user = user; next();
    } catch (e) { next(e); }
};
const adminOnly = (req, res, next) => (req.user?.role === 'admin' ? next() : res.status(403).json({ error: 'Admins only.' }));
const admin = [auth, adminOnly];
const allow = (p) => [auth, (req, res, next) => (U.can(req.user, p) ? next() : res.status(403).json({ error: 'You do not have access to this.' }))];

app.use((req,res,next)=>{
 if(!['POST','PUT','PATCH'].includes(req.method)||req.path.startsWith('/api/music-store/'))return next();
 if(/^\/api\/admin\/(templates|validate|taxonomy|assignments)(\/|$)/i.test(req.path))return auth(req,res,()=>parseLarge(req,res,next));
 return small(req,res,next);
});
assignments(app,auth,adminOnly,h);
import {audience} from './audience.mjs';
audience(app,S.pool,admin,h,trusted);
reports(app,S.pool,admin,h,throttle);
const fails = new Map(); // "ip" or "user:name" -> { n, until }
setInterval(() => { const now = Date.now(); for (const [k, v] of fails) if (now > v.until) fails.delete(k); }, 10 * 60_000).unref();
const locked = (k, max) => { const f = fails.get(k); return !!f && f.n >= max && Date.now() < f.until; };
const fail = (k) => { if(fails.size>=10000)fails.delete(fails.keys().next().value); const f = fails.get(k); fails.set(k, { n: (f && Date.now() < f.until ? f.n : 0) + 1, until: Date.now() + 15 * 60_000 }); };

// { username, password } -> { token, expires, user }. (No username = "admin", so the old password-only form still works.)
app.post('/api/admin/login', concurrency(3), h(async (req, res) => {
    const name = String(req.body?.username ?? 'admin').trim().toLowerCase().slice(0, 40), ipk = req.ip, uk = `user:${name}`;
    if (locked(ipk, 8) || locked(uk, 20)) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
    if(typeof req.body?.password!=='string'||req.body.password.length>200)return res.status(400).json({error:'Invalid login input.'});
    const user = await U.verifyLogin(name, req.body?.password);
    if (!user) { fail(ipk); fail(uk); return res.status(401).json({ error: 'Wrong username or password.' }); }
    fails.delete(ipk); fails.delete(uk);
    const {session_version,...profile}=user;res.json({ ...mint(user), user:profile });
}));
app.get('/api/admin/me', auth, (req, res) => res.json({ user: req.user }));
app.post('/api/admin/password',throttle(10,60000),auth,(req,res,next)=>typeof req.body?.current==='string'&&req.body.current.length<=200?next():res.status(400).json({error:'Enter current password.'}), h(async (req, res) => { await U.changeOwnPassword(req.user.id, req.body?.current, req.body?.next); res.json({ ok: true }); }));

// Creator accounts (admin only). Accounts are disabled, never deleted, so the templates they made keep their author.
app.get('/api/admin/users', ...admin, h(async (_req, res) => res.json({ users: await U.listUsers() })));
app.post('/api/admin/users', ...admin, h(async (req, res) => res.status(201).json({ user: await U.createUser(req.body ?? {}) })));
app.patch('/api/admin/users/:id', ...admin, h(async (req, res) => {
    const { displayName, role, active, password, permissions } = req.body ?? {};
    res.json({ user: await U.updateUser(Number(req.params.id), { displayName, role, active, password, permissions }) });
}));

// ---------------------------------------------------------------- public (what the website calls)
app.get('/api/ready',throttle(30,60000),h(async(_req,res)=>{await S.pool.query('select 1');res.json({ok:true})}));
app.get('/api/health', (_req, res) => res.json({ ok: true }));

import {publicCatalog,editorSlots,sharedRead} from './burst.mjs';
const catalogPayload=publicCatalog();
app.get('/api/templates/preview-index',throttle(60,60000),h(async(req,res)=>{
 const m=await S.getManifest();
 res.type('json').send(catalogPayload(m).index);
}));
const editorBody=sharedRead(id=>S.getBody(id));
// Listing data for every template + taxonomy. The browser sends ?v=<version it has>; if unchanged we answer with a few bytes.
app.get('/api/templates/manifest', h(async (req, res) => {
    const m = await S.getManifest();
    res.set('Cache-Control', 'no-cache');
    if (String(req.query.v) === String(m.version)) return res.json({ version: m.version, notModified: true });
    res.type('json').send(catalogPayload(m).manifest); // templates in review are never listed publicly
}));

// Anonymous browser editor needs the approved timeline. No public GET or bulk timeline endpoint.
const cloudPreviews=cloudArchive();
const warmPreviews=installPreviews(app,S,cloudPreviews??(process.env.PREVIEW_DB_CACHE==='1'?previewArchive(S.pool):null));
if(cloudPreviews)console.info('Preview KV configured');
app.get('/api/templates/:id', (_req,res)=>res.status(410).json({error:'Open this template in the current MotionStudio editor.'}));
app.post('/api/templates/:id/open', editorRequest(trusted,production), throttle(12,60000), throttle(60,3600000), throttle(240,60000,{keyFor:()=> 'all',capacity:1}), editorSlots(), h(async (req, res) => {
    if (!S.ID_RE.test(req.params.id)) return res.status(404).json({error:'Not found.'});
    const body = await editorBody(req.params.id);
    if (!body) return res.status(404).json({ error: 'Not found.' });
    res.set({'Cache-Control':'private, no-store, max-age=0','Pragma':'no-cache','X-Content-Type-Options':'nosniff'});
    res.json(body);
}));

// ---------------------------------------------------------------- music library
// Public: active tracks (no beats, to stay small). ?kind=music|sfx &mood= &q=. One track by id includes its precomputed beat times.
app.get('/api/music', h(async (req, res) => { res.set('Cache-Control', 'public, max-age=300'); res.json({ items: await M.list(req.query) }); }));
app.get('/api/music/:id', h(async (req, res) => {
    const t = await M.getOne(req.params.id);
    if (!t) return res.status(404).json({ error: 'Not found.' });
    res.set('Cache-Control', 'public, max-age=3600'); res.json(t);
}));
// Admin only (licensing): { mime, size } -> signed upload instructions + a "ref". The browser sends the file straight to the storage provider, then POSTs the metadata with that ref.
app.get('/api/admin/music', ...allow('music'), h(async (req, res) => res.json({ items: await M.list(req.query, true), storage: { provider: M.storage.name, ready: M.storage.ready } })));
app.post('/api/admin/music/upload-url', ...allow('music'), h(async (req, res) => res.json(await M.signUpload(req.body ?? {}))));
app.post('/api/admin/music', ...allow('music'), h(async (req, res) => {
    let track = await M.register(req.body ?? {}, req.user.id);
    if (!U.can(req.user, 'music_manage')) track = await M.update(track.id, { active: false });
    res.status(201).json({ track });
}));
app.patch('/api/admin/music/:id', ...allow('music_manage'), h(async (req, res) => res.json({ track: await M.update(req.params.id, req.body ?? {}) })));

// ---------------------------------------------------------------- music server (MUSIC_URL), for creators and limited admins
// The music server only takes uploads from a full admin. For everyone else we check their access here, then forward the
// request using a separate service-only credential. Never send the studio's admin token to another host.
const MUSIC_URL = (process.env.MUSIC_URL ?? '').replace(/\/$/, '');
const MUSIC_SERVICE_TOKEN=process.env.MUSIC_SERVICE_TOKEN||'';
if(MUSIC_URL){const u=new URL(MUSIC_URL);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)throw Error('MUSIC_URL requires a clean HTTPS URL');}
const MUSIC_READY=!!MUSIC_URL&&MUSIC_SERVICE_TOKEN.length>=32&&MUSIC_SERVICE_TOKEN!==ADMIN_SECRET;
const SONG_ID = /^[A-Za-z0-9_-]{1,120}$/;
const deny = (msg, status = 403) => Object.assign(new Error(msg), { status });
async function songIds() {
    const r = await fetch(`${MUSIC_URL}/index.json`, { cache: 'no-store', redirect:'error', signal:AbortSignal.timeout(10000),headers: { 'Cache-Control': 'no-cache' } });
    if (!r.ok) throw deny('Could not reach the music server.', 424);
    return new Set((await r.json()).map(s => s.id));
}
async function forward(res, path, options) {
    if(!MUSIC_READY)throw deny('Music service credentials are not configured.',424);
    const r=await fetch(`${MUSIC_URL}${path}`,{...options,redirect:'error',signal:AbortSignal.timeout(20000),headers:{...options.headers,Authorization:`Bearer ${MUSIC_SERVICE_TOKEN}`}});
    // Never relay arbitrary HTML or an unbounded upstream response under the studio API origin.
    const reader=r.body?.getReader();let size=0;const parts=[];
    if(reader)try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2*1024*1024)throw deny('Music service response too large.',502);parts.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
    const body=Buffer.concat(parts).toString('utf8');let data;try{data=body?JSON.parse(body):{ok:r.ok};}catch{throw deny('Unexpected music service response.',502);}
    res.status(r.status).json(data);
}
const ready = (_req, res, next) => (MUSIC_READY ? next() : res.status(424).json({ error: 'Set independent music service credentials on the API server.' }));
app.put('/api/music-store/file/:id', ...allow('music'), ready, writeRate, writeSlots, express.raw({ type: () => true, limit: '5mb', inflate:false }), h(async (req, res) => {
    const { id } = req.params;
    if (!SONG_ID.test(id) || !Buffer.isBuffer(req.body) || !req.body.length) throw deny('Invalid upload.', 400);
    if (!isMp3(req.body)) throw deny('Expected an MP3 file. Re-encode the track and retry.', 415);
    if (!U.can(req.user, 'music_manage') && (await songIds()).has(id)) throw deny('You can add new songs, but not replace existing ones.');
    await forward(res, `/file/${id}`, { method: 'PUT', body: req.body, headers: { 'Content-Type': 'audio/mpeg' } });
}));
app.post('/api/music-store/index', ...allow('music'), ready, writeRate, writeSlots, express.text({ type: () => true, limit: '1mb', inflate:false }), h(async (req, res) => {
    let b; try { b = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { throw deny('Invalid JSON.', 400); }
    const add = Array.isArray(b?.add) ? b.add : [], remove = Array.isArray(b?.remove) ? b.remove : [];
    if (add.length>200||remove.length>200||!add.every(s => typeof s?.id === 'string' && SONG_ID.test(s.id))||!remove.every(s=>typeof s==='string'&&SONG_ID.test(s))) throw deny('Invalid song.', 400);
    if (!U.can(req.user, 'music_manage')) {
        const have = await songIds();
        if (remove.length || add.some(s => have.has(s.id))) throw deny('You can add new songs, but not change or delete existing ones.');
        await hold(add, req.user.id); // not live yet
        const list = await fetch(`${MUSIC_URL}/index.json`, { cache: 'no-store',redirect:'error',signal:AbortSignal.timeout(10000) });
        return res.json(await list.json());
    }
    await forward(res, '/index', { method: 'POST', body: JSON.stringify({ ...(add.length ? { add } : {}), ...(remove.length ? { remove } : {}) }), headers: {} });
}));

pendingRoutes(app, { auth, h, forward });

// ---------------------------------------------------------------- admin
// Admin: sees and controls everything. Creator: sees only their own templates and can change them only until they are published.
// Statuses: draft (creator working) -> review (waiting for an admin) -> approved (live). Admin can set any status.
const isAdmin = (u) => U.can(u, 'templates'); // full admin, or a limited admin given "templates"
const owns = (u, t) => !!t && t.createdBy === u.id;
const canSee = (u, t) => !!t && (isAdmin(u) || owns(u, t));
const canEdit = (u, t) => !!t && (isAdmin(u) || (owns(u, t) && t.status !== 'approved'));
// content changes and deletes: creators only while it is a draft (canEdit still lets them pull a review back)
const canWrite = (u, t) => !!t && (isAdmin(u) || (owns(u, t) && t.status === 'draft'));
const metaFor = (u, m) => { if (isAdmin(u) || !m || typeof m !== 'object') return m; const { featured, ...rest } = m; return rest; }; // only admins can feature
const STATUSES = ['draft', 'review', 'approved'];

app.get('/api/admin/templates', auth, h(async (req, res) => {
    const [m, items] = await Promise.all([S.getManifest(), S.listForAdmin(isAdmin(req.user) ? null : req.user.id)]);
    const storage = req.user.role === 'admin' ? await S.storageUsage().catch(() => null) : undefined;
    res.set('Cache-Control','private, no-store').json({ version: m.version, taxonomy: m.taxonomy, items, storage, previewKV: req.user.role === "admin" ? (cloudPreviews?.counts ?? null) : undefined });
}));

app.get('/api/admin/templates/:id', auth, h(async (req, res) => {
    const t = await S.getOne(req.params.id, isAdmin(req.user) ? null : req.user.id);
    if (!canSee(req.user, t)) return res.status(404).json({ error: 'Not found.' });
    res.json({ ...t, editable: canEdit(req.user, t) });
}));

// { ...template, meta? } -> { body, meta }
const split = (raw) => { const { meta, ...body } = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}; return { body, meta }; };
const nameOf = (body) => body.id ?? body.name ?? '(unnamed)';

// Start from scratch: returns a valid blank template body (not saved). Query: ?name=&format=vertical|horizontal|square&duration=&photos=&fps=
// The admin page turns it into a draft, opens it in the editor, and uploads it like any other template.
app.get('/api/admin/blank', auth, h(async (req, res) => {
    const body = S.blank(req.query);
    const r = S.build({ body });
    if (r.errors) return res.status(500).json({ error: r.errors.join(' ') });
    res.json({ body: r.body, warnings: r.warnings });
}));

// Dry run: runs the exact same checks as a real save, writes nothing.
app.post('/api/admin/validate', auth, h(async (req, res) => {
    const list = req.body?.templates;
    if (!Array.isArray(list) || !list.length || list.length > 200) return res.status(400).json({ error: 'Send { "templates": [ … ] } with 1–200 templates.' });
    res.json({ results: await mapBatch(list, async (raw) => {
        const { body, meta } = split(raw), r = S.build({ body, meta });
        if (r.errors) return { id: nameOf(body), ok: false, errors: r.errors };
        const miss = await M.missing(r.body);
        return miss.length ? { id: r.id, ok: false, errors: miss } : { id: r.id, ok: true, warnings: r.warnings, category: r.row.category };
    }) });
}));

// Upload / bulk import / save-from-scratch. Body: { templates: [ <template JSON, optionally with a "meta" block>, … ] }.
// New templates start as 'draft' for creators and 'review' for admins. Same id = replace, but only a template you are allowed to edit.
app.post('/api/admin/templates', auth, h(async (req, res) => {
    const list = req.body?.templates;
    if (!Array.isArray(list) || !list.length || list.length > 200) return res.status(400).json({ error: 'Send { "templates": [ … ] } with 1–200 templates.' });
    if(list.some(x=>!x||typeof x!=='object'||Array.isArray(x)))return res.status(400).json({error:'Invalid template entry.'});
    const built = list.map((raw) => { const { body, meta } = split(raw); return { body, r: S.build({ body, meta: metaFor(req.user, meta) }) }; });
    const ids=built.filter(x=>!x.r.errors).map(x=>x.r.id);
    if(new Set(ids).size!==ids.length)return res.status(409).json({error:'Duplicate template IDs in this batch.'});
    const info = await S.getInfo(built.filter(x => !x.r.errors).map(x => x.r.id));
    const good = [], results = [];
    for (const { body, r } of built) {
        if (r.errors) { results.push({ id: nameOf(body), ok: false, errors: r.errors }); continue; }
        const ex = info.get(r.id);
        if (ex && !canWrite(req.user, ex)) { results.push({ id: r.id, ok: false, errors: ['This id already belongs to another template that you cannot change. Rename it.'] }); continue; }
        const miss = await M.missing(r.body);
        if (miss.length) { results.push({ id: r.id, ok: false, errors: miss }); continue; }
        good.push(r); results.push({ id: r.id, ok: true, warnings: r.warnings });
    }
    if (good.length) {
        const replaced = await S.saveTemplates(good, isAdmin(req.user) ? 'review' : 'draft', req.user.id, !isAdmin(req.user));
        results.forEach(x => { if (x.ok && replaced.has(x.id)) x.replaced = true; });
        // a creator changing something already in review pulls it back to draft, so an admin never approves a version that changed under them
        const back = !isAdmin(req.user) ? [...replaced].filter(id => info.get(id)?.status === 'review') : [];
        if (back.length) await S.setStatus(back, 'draft');
        if (isAdmin(req.user)) warmPreviews([...replaced]);
    }
    res.json({ results });
}));

// Change status. Body: { ids: [...], status: 'draft' | 'review' | 'approved' }.
// Creator: draft -> review (submit) and review -> draft (withdraw), on their own unpublished templates only. Admin: anything, incl. approve/unpublish.
// Publishing (and a creator submitting) re-runs the full validation. An admin can always pull a template back to review to fix it.
app.post('/api/admin/status', auth, h(async (req, res) => {
    const { ids, status } = req.body ?? {};
    if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !ids.every(i => typeof i === 'string')) return res.status(400).json({ error: 'Send { "ids": [ … ], "status": "draft" | "review" | "approved" }.' });
    if (!STATUSES.includes(status)) return res.status(400).json({ error: 'status must be "draft", "review" or "approved".' });
    if (!isAdmin(req.user) && status === 'approved') return res.status(403).json({ error: 'Only an admin can publish.' });
    const results = [], ok = [];
    for (const id of ids) {
        const ex = await S.getOne(id, isAdmin(req.user) ? null : req.user.id);
        if (!canSee(req.user, ex)) { results.push({ id, ok: false, errors: ['Not found.'] }); continue; }
        if (!canEdit(req.user, ex)) { results.push({ id, ok: false, errors: ['Published templates can only be changed by an admin.'] }); continue; }
        if (status === 'approved' || (status === 'review' && !isAdmin(req.user))) { const r = S.build({}, ex), errs = r.errors ?? await M.missing(r.body); if (errs.length) { results.push({ id, ok: false, errors: errs }); continue; } }
        if (status === 'review' && !isAdmin(req.user) && !ex.body.reel && !ex.body.noReel) { results.push({ id, ok: false, errors: ['Add a reference reel link, or choose None.'] }); continue; }
        ok.push(id); results.push({ id, ok: true });
    }
    const note = isAdmin(req.user) && status === 'draft' ? String(req.body.note ?? '').trim().slice(0, 500) || null : null; // only an admin can leave a note
    if (ok.length) {
        const changed = await S.setStatus(ok, status, note, isAdmin(req.user)?null:req.user.id);
        if (status === 'approved') warmPreviews(changed);
        else if (isAdmin(req.user)) void cloudPreviews?.remove(changed);
    }
    res.json({ results });
}));

// Edit. Admin: any template (live edits are live immediately). Creator: own draft/review only; editing one in review sends it back to draft.
// Body: { meta?: {category, festival, lang, tags, hook, thumb, featured*}, body?: <template JSON> }   (*admin only)
app.put('/api/admin/templates/:id', auth, h(async (req, res) => {
    const ex = await S.getOne(req.params.id, isAdmin(req.user) ? null : req.user.id);
    if (!canSee(req.user, ex)) return res.status(404).json({ error: 'Not found.' });
    if (!canWrite(req.user, ex)) return res.status(403).json({ error: 'Only drafts can be edited. Pull it back from review first; live templates are changed by an admin.' });
    const r = S.build({ body: req.body?.body, meta: metaFor(req.user, req.body?.meta) }, ex);
    if (r.errors) return res.status(422).json({ error: r.errors.join(' '), errors: r.errors });
    const miss = await M.missing(r.body);
    if (miss.length) return res.status(422).json({ error: miss.join(' '), errors: miss });
    await S.saveTemplates([r], ex.status, ex.createdBy, !isAdmin(req.user),req.body.expectedVersion);
    if (ex.status === 'approved') warmPreviews([ex.id]);
    let status = ex.status;
    if (!isAdmin(req.user) && ex.status === 'review') { await S.setStatus([ex.id], 'draft'); status = 'draft'; }
    res.json({ ok: true, warnings: r.warnings, status });
}));

// Delete. Admin: any. Creator: own unpublished templates.
app.delete('/api/admin/templates/:id', auth, h(async (req, res) => {
    const ex = (await S.getInfo([req.params.id])).get(req.params.id);
    if (!canSee(req.user, ex)) return res.status(404).json({ error: 'Not found.' });
    if (!canWrite(req.user, ex)) return res.status(403).json({ error: 'Published templates can only be deleted by an admin.' });
    await S.deleteTemplate(req.params.id,isAdmin(req.user)?null:req.user.id);
    if (ex.status==='approved') void cloudPreviews?.remove([req.params.id]);
    res.json({ ok: true });
}));

// Filter chips: { languages:[{id,label}], categories:[{id,label:{en,ta},colors}], festivals:[{id,label:{en,ta},colors}] }
app.put('/api/admin/taxonomy', ...allow('categories'), h(async (req, res) => {
    const t = req.body?.taxonomy;
    if (!t || !Array.isArray(t.languages) || !Array.isArray(t.categories) || !Array.isArray(t.festivals)) return res.status(422).json({ error: 'taxonomy needs languages, categories and festivals arrays.' });
    await S.saveTaxonomy(t);
    res.json({ ok: true });
}));

// Visit counting: one row per template, visitor and day. Only live templates are counted.
app.post('/api/templates/:id/view', h(async (req, res) => {
    const v = String(req.body?.visitor ?? '');
    if (S.ID_RE.test(req.params.id)&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)) await S.pool.query(`insert into template_views (template_id, visitor) select id, $2 from templates where id = $1 and status = 'approved'
        on conflict (template_id, visitor, day) do update set views = least(template_views.views + 1, 50)`, [req.params.id, v]);
    res.json({ ok: true });
}));
app.get('/api/admin/analytics', auth, h(async (req, res) => {
    const mine = isAdmin(req.user) ? null : (await S.listForAdmin(req.user.id)).map(t => t.id);
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 1), 90), id = String(req.query.id ?? '');
    const where = `day > current_date - $1::int and ($2 = '' or template_id = $2) and ($3::text[] is null or template_id = any($3))`, args = [days, id, mine];
    const [total, daily, per] = await Promise.all([
        S.pool.query(`select coalesce(sum(views),0)::int as views, count(distinct visitor)::int as users from template_views where ${where}`, args),
        S.pool.query(`select to_char(d, 'YYYY-MM-DD') as day, coalesce(sum(v.views),0)::int as views, count(distinct v.visitor)::int as users
            from generate_series(current_date - ($1::int - 1), current_date, interval '1 day') d left join template_views v on v.day = d::date and ($2 = '' or v.template_id = $2) and ($3::text[] is null or v.template_id = any($3)) group by d order by d`, args),
        S.pool.query(`select template_id as id, coalesce(sum(views) filter (where day > current_date - $1::int),0)::int as views,
            count(distinct visitor) filter (where day > current_date - $1::int)::int as users,
            coalesce(sum(views) filter (where day > current_date - 7),0)::int as week,
            coalesce(sum(views) filter (where day <= current_date - 7 and day > current_date - 14),0)::int as before
            from template_views where day > current_date - greatest($1::int, 14) and ($2::text[] is null or template_id = any($2)) group by template_id`, [days, mine]),
    ]);
    res.json({ ...total.rows[0], days: total.rows[0].views ? daily.rows : [], templates: per.rows });
}));

app.use('/api',(_req,res)=>res.status(404).json({error:'Not found.'}));
app.use((e,_req,res,next)=>{
 if(res.headersSent)return next(e);
 if(e.type==='entity.too.large')return res.status(413).json({error:'Upload too large.'});
 if(e.type==='entity.parse.failed')return res.status(400).json({error:'Invalid JSON.'});
 if(e.type==='encoding.unsupported'||e.type==='charset.unsupported')return res.status(415).json({error:'Unsupported body encoding.'});
 if(e instanceof URIError)return res.status(400).json({error:'Invalid request path.'});
 if(e.name==='TimeoutError'||['57014','53300','57P03','ETIMEDOUT'].includes(e.code))return res.status(503).json({error:'Service temporarily unavailable.'});
 if(e.status>=400&&e.status<500)return res.status(e.status).json({error:e.message});
 console.error('API request failed',e.code||e.name);
 res.status(500).json({error:'Server error.'});
});
try{
 await S.ensureSchema();await prepareReports(S.pool);await M.ensureMusic();await U.ensureUsers({username:ADMIN_USERNAME,password:ADMIN_PASSWORD});
 await prepareAssignments();
 const prune=()=>S.pool.query("delete from template_views where day < current_date - 89").catch(()=>console.error('Analytics cleanup failed'));
 if(process.env.ANALYTICS_RETENTION_ENABLED==='1'){await prune();setInterval(prune,86400000).unref();}
 const host=process.env.BIND_HOST || (production?'0.0.0.0':'127.0.0.1');
 const server=app.listen(PORT,host,()=>console.log('MotionStudio API listening on',PORT));
 server.requestTimeout=90000;server.headersTimeout=12000;server.keepAliveTimeout=5000;server.maxHeadersCount=80;server.maxRequestsPerSocket=300;
 function stop(){server.close(()=>S.pool.end());setTimeout(()=>process.exit(1),15000).unref()}
 process.once('SIGTERM',stop);process.once('SIGINT',stop);
}catch(e){console.error('Startup failed. Check database, migrations and bootstrap settings.',e.code||e.name);await S.pool.end();process.exitCode=1}
