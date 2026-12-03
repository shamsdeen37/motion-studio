#!/usr/bin/env node
// 1) INBOX: drop raw AI output into public/templates/inbox/*.json (any file name, code fences are OK).
//    Missing listing fields are filled in, the file is validated, then moved to data/<id>.json.
// 2) Validates every template in public/templates/data and writes public/templates/manifest.json.
// Run: npm run templates      Watch mode: node scripts/build-template-index.mjs --watch
import { existsSync, watch } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'public/templates'), DATA = path.join(dir, 'data'), INBOX = path.join(dir, 'inbox');
const TAMIL = /[\u0B80-\u0BFF]/, TAMIL_FONT = 'Noto Sans Tamil';
const slug = (s) => String(s).toLowerCase().replace(/\.json$/, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

/** AI replies often wrap JSON in ```json fences or add a sentence around it. */
function parseLoose(text) {
    const a = text.indexOf('{'), b = text.lastIndexOf('}');
    if (a < 0 || b < a) throw new Error('no JSON object found');
    return JSON.parse(text.slice(a, b + 1));
}

/** Fill everything an AI is likely to omit. Never overrides a value that is already there. */
function fillDefaults(t, file, tax) {
    const texts = t.textLayers ?? [], tamil = texts.some(l => TAMIL.test(l.text ?? ''));
    if (!/^[a-z0-9_-]+$/.test(t.id ?? '')) t.id = slug(t.id || file);
    t.category ??= t.festival ? 'festival' : 'trending';
    if (t.category === 'festival' && !t.festival) { // guess the festival from name/tags
        const hay = `${t.name} ${(t.tags ?? []).join(' ')} ${t.id}`.toLowerCase();
        t.festival = tax.festivals.find(f => hay.includes(f.id.replace(/-/g, ' ')) || hay.includes(f.id) || hay.includes(f.label.en.toLowerCase()) || hay.includes(f.label.ta))?.id ?? null;
    }
    t.festival ??= null;
    t.lang ??= tamil ? 'ta' : 'en';
    t.tags ??= [...new Set([t.category, t.festival, ...String(t.name ?? '').toLowerCase().split(/\s+/)].filter(Boolean))];
    t.featured ??= false;
    t.added ??= new Date().toISOString().slice(0, 10);
    t.fps ??= 30; t.beats ??= []; t.effects ??= []; t.textLayers ??= [];
    if (tamil) {
        t.keepCase = true;
        for (const l of texts) if (TAMIL.test(l.text ?? '')) { l.font ??= TAMIL_FONT; l.weight ??= 700; }
        const need = `700 100px "${TAMIL_FONT}"`;
        t.fonts = [...new Set([...(t.fonts ?? []), need])];
    }
    return t;
}

function check(t, file, tax) {
    const langs = new Set(tax.languages.map(l => l.id)), cats = new Set(tax.categories.map(c => c.id)), fests = new Set(tax.festivals.map(f => f.id));
    const errors = [], warns = [], bad = (m) => errors.push(`${file}: ${m}`), warn = (m) => warns.push(`${file}: ${m}`);
    if (!/^[a-z0-9_-]+$/.test(t.id ?? '')) { bad('"id" must be lowercase letters, digits, _ or -'); return { errors, warns }; }
    if (file !== `${t.id}.json` && !file.startsWith('inbox/')) bad(`file name must be "${t.id}.json"`);
    if (!t.name) bad('missing "name"');
    if (!cats.has(t.category)) bad(`unknown category "${t.category}" (add it to taxonomy.json)`);
    if (!langs.has(t.lang)) bad(`"lang" must be one of ${[...langs]}`);
    if (t.festival && !fests.has(t.festival)) bad(`unknown festival "${t.festival}" (add it to taxonomy.json)`);
    if (t.category === 'festival' && !t.festival) bad('category "festival" needs a "festival" id');
    if (t.festival && t.category !== 'festival') warn('has "festival" but category is not "festival"');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(t.added ?? '')) bad('"added" must be YYYY-MM-DD');
    for (const k of ['width', 'height', 'duration', 'fps']) if (!(t[k] > 0)) bad(`missing or invalid "${k}"`);
    if (!Number.isInteger(t.requiredImages) || t.requiredImages < 0) bad('"requiredImages" must be an integer ≥ 0');
    for (const k of ['imageLayers', 'textLayers', 'effects']) if (!Array.isArray(t[k])) bad(`"${k}" must be an array`);
    if (!Array.isArray(t.tags)) bad('"tags" must be an array');
    const slots = (t.requiredImages ?? 0) + (t.cutouts ?? 0), used = new Set();
    for (const l of t.imageLayers ?? []) { used.add(l.slot); if (!(l.slot >= 0 && l.slot < slots)) bad(`image layer "${l.id}" uses slot ${l.slot} but only ${slots} slots exist`); }
    if (!t.cutouts && !t.stickerLayers && !t.scene) for (let i = 0; i < (t.requiredImages ?? 0); i++) if (!used.has(i)) warn(`photo slot ${i} is never used`);
    for (const l of [...(t.imageLayers ?? []), ...(t.textLayers ?? [])]) {
        if (!(l.end > l.start)) bad(`layer "${l.id}" needs start < end`);
        if (l.end > t.duration + 0.01) warn(`layer "${l.id}" ends after the template duration`);
    }
    const tamilText = (t.textLayers ?? []).filter(l => TAMIL.test(l.text ?? ''));
    if (t.lang === 'ta' && !tamilText.length) warn('lang is "ta" but no text layer contains Tamil');
    if (tamilText.some(l => !l.font)) bad('Tamil text layers must set "font" (e.g. "Noto Sans Tamil")');
    if (tamilText.length && t.lang !== 'ta') warn('contains Tamil text but lang is not "ta"');
    return { errors, warns };
}

async function run() {
    const tax = JSON.parse(await readFile(path.join(dir, 'taxonomy.json'), 'utf8'));
    const errors = [], inboxErrors = [], warns = [], items = [], seen = new Set();
    await mkdir(INBOX, { recursive: true });

    // ---- 1) inbox -> data
    for (const f of (await readdir(INBOX)).filter(f => f.endsWith('.json')).sort()) {
        let t;
        try { t = fillDefaults(parseLoose(await readFile(path.join(INBOX, f), 'utf8')), f, tax); } catch (e) { inboxErrors.push(`inbox/${f}: ${e.message}`); continue; }
        const r = check(t, `inbox/${f}`, tax);
        if (existsSync(path.join(DATA, `${t.id}.json`))) r.errors.push(`inbox/${f}: id "${t.id}" already exists in data/ — change "id" (e.g. …_002)`);
        warns.push(...r.warns);
        if (r.errors.length) { inboxErrors.push(...r.errors); continue; }
        await writeFile(path.join(DATA, `${t.id}.json`), JSON.stringify(t));
        await rm(path.join(INBOX, f));
        console.log(`➜ inbox/${f} → data/${t.id}.json (${t.lang}, ${t.category}${t.festival ? '/' + t.festival : ''})`);
    }

    // ---- 2) validate everything + build manifest
    for (const file of (await readdir(DATA)).filter(f => f.endsWith('.json')).sort()) {
        let t;
        try { t = JSON.parse(await readFile(path.join(DATA, file), 'utf8')); } catch (e) { errors.push(`${file}: invalid JSON — ${e.message}`); continue; }
        const r = check(t, file, tax); warns.push(...r.warns); errors.push(...r.errors);
        if (seen.has(t.id)) errors.push(`${file}: duplicate id`); seen.add(t.id);
        if (r.errors.length) continue;
        items.push({
            id: t.id, name: t.name, category: t.category, festival: t.festival ?? null, lang: t.lang, tags: t.tags ?? [],
            duration: t.duration, requiredImages: t.requiredImages, width: t.width, height: t.height,
            featured: !!t.featured, added: t.added, hook: (t.textLayers?.[0]?.text ?? t.name).slice(0, 40),
            ...(existsSync(path.join(dir, 'thumbs', `${t.id}.webp`)) ? { thumb: `thumbs/${t.id}.webp` } : {}),
        });
    }
    warns.forEach(w => console.warn('⚠ ' + w));
    if (inboxErrors.length) { inboxErrors.forEach(e => console.error('✖ ' + e)); console.error(`↳ ${inboxErrors.length} inbox problem(s): those files stay in inbox/ until fixed (other templates are unaffected).`); }
    if (errors.length) { errors.forEach(e => console.error('✖ ' + e)); console.error(`\n${errors.length} problem(s) — manifest NOT written. Fix and re-run (inbox files stay in inbox).`); return false; }
    items.sort((a, b) => b.added.localeCompare(a.added) || a.id.localeCompare(b.id));
    await writeFile(path.join(dir, 'manifest.json'), JSON.stringify({ version: 1, count: items.length, taxonomy: tax, items }));
    console.log(`✔ ${items.length} templates indexed → public/templates/manifest.json`);
    return true;
}

if (process.argv.includes('--watch')) {
    let h, busy = false;
    const go = () => { clearTimeout(h); h = setTimeout(async () => { if (busy) return; busy = true; try { await run(); } finally { busy = false; } }, 400); };
    await mkdir(INBOX, { recursive: true });
    await run();
    for (const p of [INBOX, DATA, path.join(dir, 'taxonomy.json')]) watch(p, go);
    console.log('👀 watching public/templates (inbox, data, taxonomy)…');
} else if (!(await run())) process.exit(1);
