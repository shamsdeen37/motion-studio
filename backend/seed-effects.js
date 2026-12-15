// One showcase template per effect category, so you can see every effect of the effects pack running in a real template.
//   node seed-effects.js          -> creates them as 'review' (open Admin, check, approve what you like)
//   node seed-effects.js --live   -> publishes them straight away
// Safe to run again: same ids are replaced.
import * as S from './store.js';

const G = {
    Camera: [['shake', {}], ['zoom', { amount: 0.25, curve: 'pulse' }], ['heartbeat', {}], ['whip', { angle: 6 }], ['swing', { angle: 5, cycles: 2, curve: 'bell' }], ['spin', {}], ['bounce', { amount: 0.05, cycles: 3 }], ['flip', {}]],
    Glitch: [['glitch', {}], ['rgb-split', {}], ['chroma', { amount: 0.02, curve: 'pulse' }], ['vhs', { curve: 'hold' }], ['hslice', { count: 8 }], ['wave', { amount: 0.03, curve: 'bell' }], ['flicker', { curve: 'flat' }], ['strobe', { rate: 3, curve: 'flat' }]],
    Colour: [['filter', { mode: 'grayscale', curve: 'hold' }], ['filter', { mode: 'sepia', curve: 'hold' }], ['filter', { mode: 'invert', curve: 'hold' }], ['filter', { mode: 'hue', curve: 'hold' }], ['filter', { mode: 'vivid', curve: 'hold' }], ['filter', { mode: 'duotone', curve: 'hold' }], ['tint', { color: '#ff8a3d', blend: 'soft-light', intensity: 0.7, curve: 'hold' }], ['tint', { color: '#3d8bff', blend: 'soft-light', intensity: 0.7, curve: 'hold' }]],
    Light: [['flash', { color: '#ffffff', intensity: 0.9 }], ['glow', { amount: 0.03, curve: 'hold' }], ['glow', { amount: 0.07, alpha: 0.9, curve: 'hold' }], ['leak', { curve: 'hold' }], ['vignette', { curve: 'hold' }], ['spotlight', { intensity: 0.8 }], ['sparkle', { count: 28 }], ['confetti', { count: 80 }]],
    Film: [['scanlines', { curve: 'hold' }], ['filmgrain', { curve: 'hold' }], ['zoomblur', { amount: 0.2, curve: 'pulse' }], ['motionblur', { amount: 0.06, curve: 'pulse' }], ['mirror', { mode: 'h', curve: 'hold' }], ['mirror', { mode: 'quad', curve: 'hold' }], ['iris', {}], ['curtain', { curve: 'bell' }]],
};

const out = [];
for (const [cat, list] of Object.entries(G)) {
    const step = 1.4, duration = +(list.length * step + 0.6).toFixed(2);
    const body = S.blank({ name: `Effects pack - ${cat}`, photos: 3, duration });
    body.id = `effects_pack_${cat.toLowerCase()}`;
    body.textLayers[0].text = cat.toUpperCase();
    body.textLayers[0].end = duration;
    body.effects = list.map(([type, p], i) => ({ type, start: +(0.3 + i * step).toFixed(2), duration: p.curve === 'hold' ? 1.2 : 0.8, intensity: 1, ...p }));
    const r = S.build({ body, meta: { category: 'effects', tags: ['effects', cat.toLowerCase()], hook: `${list.length} ${cat.toLowerCase()} effects` } });
    if (r.errors) console.log(`SKIP ${cat}: ${r.errors.join(' | ')}`); else { out.push(r); if (r.warnings.length) console.log(`warn ${r.id}: ${r.warnings.join(' | ')}`); }
}
if (out.length && process.env.DATABASE_URL) await S.saveTemplates(out, process.argv.includes('--live') ? 'approved' : 'review');
console.log(`${process.env.DATABASE_URL ? 'saved' : 'validated (no DATABASE_URL, nothing saved)'}: ${out.length}/${Object.keys(G).length} templates`);
await S.pool.end();
