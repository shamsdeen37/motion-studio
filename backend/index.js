import 'dotenv/config';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import * as S from './store.js';

const { DATABASE_URL, ADMIN_PASSWORD, ADMIN_SECRET, CORS_ORIGIN, PORT = 8787 } = process.env;
if (!DATABASE_URL || !ADMIN_PASSWORD || !ADMIN_SECRET) { console.error('Set DATABASE_URL, ADMIN_PASSWORD and ADMIN_SECRET (see .env.example).'); process.exit(1); }

const app = express();
app.set('trust proxy', 1);
app.use(compression()); // gzip: manifest + template bodies shrink ~5-8x (matters for Render's free bandwidth)
app.use(cors({ origin: CORS_ORIGIN ? CORS_ORIGIN.split(',').map(s => s.trim()) : true, maxAge: 86400 }));
app.use(express.json({ limit: '8mb' }));
const h = (fn) => (req, res, next) => fn(req, res).catch(next);

// ---------------------------------------------------------------- admin auth (password -> signed 12 h token, no extra deps)
const hmac = (s) => crypto.createHmac('sha256', ADMIN_SECRET).update(s).digest('hex');
const same = (a, b) => { const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest(); return crypto.timingSafeEqual(x, y); };
const tokenOk = (t = '') => { const [exp, sig] = t.split('.'); return !!exp && !!sig && Date.now() < +exp && same(sig, hmac(exp)); };
const auth = (req, res, next) => (tokenOk((req.headers.authorization ?? '').replace(/^Bearer /, '')) ? next() : res.status(401).json({ error: 'Not logged in.' }));

const fails = new Map(); // ip -> { n, until }
setInterval(() => { const now = Date.now(); for (const [k, v] of fails) if (now > v.until) fails.delete(k); }, 10 * 60_000).unref();
app.post('/api/admin/login', (req, res) => {
    const ip = req.ip, f = fails.get(ip);
    if (f && f.n >= 8 && Date.now() < f.until) return res.status(429).json({ error: 'Too many attempts. Try again later.' });
    if (!same(req.body?.password ?? '', ADMIN_PASSWORD)) { fails.set(ip, { n: (f && Date.now() < f.until ? f.n : 0) + 1, until: Date.now() + 15 * 60_000 }); return res.status(401).json({ error: 'Wrong password.' }); }
    fails.delete(ip);
    const exp = Date.now() + 12 * 3600_000;
    res.json({ token: `${exp}.${hmac(String(exp))}`, expires: exp });
});

// ---------------------------------------------------------------- public (what the website calls)
app.get('/api/health', (_req, res) => res.json({ ok: true }));

// Listing data for every template + taxonomy. The browser sends ?v=<version it has>; if unchanged we answer with a few bytes.
app.get('/api/templates/manifest', h(async (req, res) => {
    const m = await S.getManifest();
    res.set('Cache-Control', 'no-cache');
    if (String(req.query.v) === String(m.version)) return res.json({ version: m.version, notModified: true });
    res.json({ version: m.version, taxonomy: m.taxonomy, items: m.items.filter(t => t.status === 'approved') }); // templates in review are never listed publicly
}));

// Full template body. The client asks for ?v=<updatedAt>, so a given URL never changes -> cache it hard (browser + CDN).
app.get('/api/templates/:id', h(async (req, res) => {
    const body = await S.getBody(req.params.id);
    if (!body) return res.status(404).json({ error: 'Not found.' });
    res.set('Cache-Control', req.query.v ? 'public, max-age=31536000, immutable' : 'no-cache');
    res.json(body);
}));

// ---------------------------------------------------------------- admin
app.get('/api/admin/templates', auth, h(async (_req, res) => { const m = await S.getManifest(true); res.json({ version: m.version, taxonomy: m.taxonomy, items: m.items }); }));

app.get('/api/admin/templates/:id', auth, h(async (req, res) => {
    const t = await S.getOne(req.params.id);
    t ? res.json(t) : res.status(404).json({ error: 'Not found.' });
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

// Dry run: runs the exact same checks as a real save, writes nothing, touches no database. The admin page calls this while you edit.
app.post('/api/admin/validate', auth, h(async (req, res) => {
    const list = req.body?.templates;
    if (!Array.isArray(list) || !list.length || list.length > 200) return res.status(400).json({ error: 'Send { "templates": [ … ] } with 1–200 templates.' });
    res.json({ results: list.map((raw) => { const { body, meta } = split(raw); const r = S.build({ body, meta }); return r.errors ? { id: nameOf(body), ok: false, errors: r.errors } : { id: r.id, ok: true, warnings: r.warnings, category: r.row.category }; }) });
}));

// Upload / bulk import. Body: { templates: [ <template JSON, optionally with a "meta" block>, … ] }. Same id = replace.
app.post('/api/admin/templates', auth, h(async (req, res) => {
    const list = req.body?.templates;
    if (!Array.isArray(list) || !list.length || list.length > 200) return res.status(400).json({ error: 'Send { "templates": [ … ] } with 1–200 templates.' });
    const good = [], results = [];
    for (const raw of list) {
        const { body, meta } = split(raw);
        const r = S.build({ body, meta });
        if (r.errors) results.push({ id: nameOf(body), ok: false, errors: r.errors });
        else { good.push(r); results.push({ id: r.id, ok: true, warnings: r.warnings }); }
    }
    if (good.length) { const replaced = await S.saveTemplates(good); results.forEach(x => { if (x.ok && replaced.has(x.id)) x.replaced = true; }); }
    res.json({ results });
}));

// Approve = publish to visitors; unpublish = send back to review. Body: { ids: [...], status: 'approved' | 'review' }.
// Approving re-runs the full validation on what is stored, so a template that no longer passes can't go live.
app.post('/api/admin/status', auth, h(async (req, res) => {
    const { ids, status } = req.body ?? {};
    if (!Array.isArray(ids) || !ids.length || ids.length > 200 || !ids.every(i => typeof i === 'string')) return res.status(400).json({ error: 'Send { "ids": [ … ], "status": "approved" | "review" }.' });
    if (status !== 'approved' && status !== 'review') return res.status(400).json({ error: 'status must be "approved" or "review".' });
    const results = [], ok = [];
    for (const id of ids) {
        const ex = await S.getOne(id);
        if (!ex) { results.push({ id, ok: false, errors: ['Not found.'] }); continue; }
        if (status === 'approved') { const r = S.build({}, ex); if (r.errors) { results.push({ id, ok: false, errors: r.errors }); continue; } }
        ok.push(id); results.push({ id, ok: true });
    }
    if (ok.length) await S.setStatus(ok, status);
    res.json({ results });
}));

// Edit (works on templates in review AND live ones; the status is unchanged, so a live edit is live immediately). Body: { meta?: {category, festival, lang, tags, hook, thumb, featured}, body?: <template JSON> }
app.put('/api/admin/templates/:id', auth, h(async (req, res) => {
    const ex = await S.getOne(req.params.id);
    if (!ex) return res.status(404).json({ error: 'Not found.' });
    const r = S.build({ body: req.body?.body, meta: req.body?.meta }, ex);
    if (r.errors) return res.status(422).json({ error: r.errors.join(' '), errors: r.errors });
    await S.saveTemplates([r]);
    res.json({ ok: true, warnings: r.warnings });
}));

app.delete('/api/admin/templates/:id', auth, h(async (req, res) => {
    const n = await S.deleteTemplate(req.params.id);
    n ? res.json({ ok: true }) : res.status(404).json({ error: 'Not found.' });
}));

// Filter chips: { languages:[{id,label}], categories:[{id,label:{en,ta},colors}], festivals:[{id,label:{en,ta},colors}] }
app.put('/api/admin/taxonomy', auth, h(async (req, res) => {
    const t = req.body?.taxonomy;
    if (!t || !Array.isArray(t.languages) || !Array.isArray(t.categories) || !Array.isArray(t.festivals)) return res.status(422).json({ error: 'taxonomy needs languages, categories and festivals arrays.' });
    await S.saveTaxonomy(t);
    res.json({ ok: true });
}));

app.use((e, _req, res, _next) => { console.error(e); res.status(e.type === 'entity.too.large' ? 413 : 500).json({ error: e.type === 'entity.too.large' ? 'Upload too large.' : 'Server error.' }); });
S.ensureSchema().then(() => console.log('schema ok')).catch((e) => console.error('ensureSchema failed:', e.message)).finally(() => app.listen(PORT, () => console.log(`MotionStudio API on :${PORT}`)));
