// One-off import of templates you already have.
//   node seed.js ../public/templates      -> reads manifest.json (+ taxonomy) and data/<id>.json
//   node seed.js --dir ./generated        -> reads every *.json in a folder (one template or an array per file, optional "meta" block)
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as S from './store.js';

const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const items = [];
let taxonomy = null;

if (process.argv[2] === '--dir') {
    const dir = process.argv[3];
    for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) {
        for (const raw of [].concat(read(join(dir, f)))) { const { meta, ...body } = raw; items.push({ file: f, body, meta }); }
    }
} else {
    const dir = process.argv[2];
    if (!dir) { console.error('usage: node seed.js <public/templates folder> | node seed.js --dir <folder>'); process.exit(1); }
    const m = read(join(dir, 'manifest.json'));
    taxonomy = m.taxonomy;
    for (const it of m.items) items.push({ file: it.id, body: read(join(dir, 'data', `${it.id}.json`)), meta: { category: it.category, festival: it.festival, lang: it.lang, tags: it.tags, hook: it.hook, thumb: it.thumb, featured: it.featured, added: it.added } });
}

const good = [];
for (const { file, body, meta } of items) {
    const r = S.build({ body, meta });
    if (r.errors) console.log(`SKIP ${file}: ${r.errors.join(' | ')}`);
    else { good.push(r); if (r.warnings.length) console.log(`warn ${r.id}: ${r.warnings.join(' | ')}`); }
}
if (good.length) await S.saveTemplates(good, 'approved'); // seeded templates go straight to live
if (taxonomy) await S.saveTaxonomy(taxonomy);
console.log(`imported ${good.length}/${items.length} templates${taxonomy ? ' + taxonomy' : ''}`);
await S.pool.end();
