// Turns the "Cupid" photo slot of a template into a built-in image sticker (no 7th slot, nothing for the visitor to upload).
//   node embed-sticker.mjs <template.json> <cupid.png|webp> [out.json] [--layer cupid] [--width 490]
// The picture is stored inside the template JSON as a data: URI (keep it under ~150 KB: template limit is 400 KB).
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';

const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args.splice(i, 2)[1]; };
const layerId = opt('layer', 'cupid'), width = Number(opt('width', 490));
const [tplPath, imgPath, outPath = tplPath.replace(/\.json$/, '.sticker.json')] = args;
if (!tplPath || !imgPath) { console.error('usage: node embed-sticker.mjs <template.json> <image.png|webp> [out.json]'); process.exit(1); }

const mime = { '.png': 'image/png', '.webp': 'image/webp' }[extname(imgPath).toLowerCase()];
if (!mime) { console.error('Use a transparent PNG or WebP.'); process.exit(1); }
const buf = readFileSync(imgPath);
if (buf.length > 150_000) console.warn(`warning: image is ${(buf.length / 1000) | 0} KB. Shrink it (about 600 px wide is plenty) so the template stays under 400 KB.`);
let aspect = 1; // height / width, read from the file header
if (mime === 'image/png') aspect = buf.readUInt32BE(20) / buf.readUInt32BE(16);
else if (buf.toString('ascii', 12, 16) === 'VP8X') aspect = (1 + buf.readUIntLE(27, 3)) / (1 + buf.readUIntLE(24, 3));

const t = JSON.parse(readFileSync(tplPath, 'utf8'));
const i = (t.imageLayers ?? []).findIndex(l => l.id === layerId);
if (i < 0) { console.error(`No image layer with id "${layerId}".`); process.exit(1); }
const old = t.imageLayers[i], slot = old.slot;
t.imageLayers.splice(i, 1);

// the old layer's animation carries over: x/y/scale/opacity keyframes become the sticker's offset/scale/opacity tracks
const bw = (old.bw?.[0]?.v ?? 0.25) * t.width, bh = (old.bh?.[0]?.v ?? 0.35) * t.height;
const sticker = {
    id: layerId, kind: 'image', src: `data:${mime};base64,${buf.toString('base64')}`, size: width, aspect: +aspect.toFixed(4),
    x: Math.round(bw / 2), y: Math.round(bh / 2 + (old.y?.[0]?.v ?? 0)), angle: 0,
    start: old.start, end: old.end, behind: old.behind, z: old.z,
    ...(old.x ? { mx: old.x } : {}), ...(old.scale ? { scale: old.scale } : {}), ...(old.opacity ? { opacity: old.opacity } : {}),
};
for (const k of Object.keys(sticker)) if (sticker[k] === undefined) delete sticker[k];
(t.stickerLayers ??= []).push(sticker);

// free the slot: layers above it shift down, the "Cupid" label goes, and the cutout count drops
t.imageLayers.forEach(l => { if (l.slot > slot) l.slot--; if (l.fallback > slot) l.fallback--; });
t.cutouts = Math.max(0, (t.cutouts ?? 0) - 1);
if (Array.isArray(t.cutoutLabels)) t.cutoutLabels = t.cutoutLabels.filter((_, k) => k !== slot - t.requiredImages);

writeFileSync(outPath, JSON.stringify(t, null, 2));
console.log(`wrote ${outPath}: cupid is now a sticker; photo slots = ${t.requiredImages} + ${t.cutouts} cutouts (was ${t.requiredImages} + ${t.cutouts + 1}).`);
