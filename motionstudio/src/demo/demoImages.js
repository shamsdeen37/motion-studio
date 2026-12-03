// Built-in demo photos: drawn once on a canvas (no files, no network, no copyright). Used as placeholders so a template
// plays with content the moment it opens (editor, admin editor, card hover preview). They are NEVER exported or saved.
const W = 540, H = 720;
const PALETTES = [
    ['#ff9a9e', '#6a3093'], ['#43cea2', '#185a9d'], ['#f6d365', '#e8505b'], ['#4facfe', '#1b1f5e'],
    ['#fa709a', '#3a1c71'], ['#30cfd0', '#330867'], ['#f7971e', '#8e2de2'], ['#a1c4fd', '#c2185b'],
];
const SKIN = ['#f1c9a5', '#d9a273', '#b9805a', '#e8b896'];

function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }

function person(ctx, cx, base, scale, shade, skin) {
    // shoulders + neck + head, simple and clean so it reads as a "portrait" at any crop
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.ellipse(cx, base + 40 * scale, 190 * scale, 210 * scale, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = skin;
    ctx.fillRect(cx - 28 * scale, base - 150 * scale, 56 * scale, 90 * scale);
    ctx.beginPath(); ctx.ellipse(cx, base - 210 * scale, 78 * scale, 96 * scale, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(30,20,25,.85)'; // hair
    ctx.beginPath(); ctx.ellipse(cx, base - 244 * scale, 84 * scale, 70 * scale, 0, Math.PI, 0); ctx.fill();
}

function makePhoto(i) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d'), r = rng(i + 3), [a, b] = PALETTES[i % PALETTES.length];
    const g = ctx.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, a); g.addColorStop(1, b);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (let k = 0; k < 14; k++) { // soft bokeh
        ctx.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.12})`;
        ctx.beginPath(); ctx.arc(r() * W, r() * H * 0.7, 20 + r() * 60, 0, Math.PI * 2); ctx.fill();
    }
    person(ctx, W * (0.42 + r() * 0.16), H * 0.8, 0.95 + r() * 0.2, 'rgba(15,12,30,.78)', SKIN[i % SKIN.length]);
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.8); // light vignette
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.35)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    return c;
}

function makeCutout(i) { // transparent background, person standing on the bottom edge
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    person(ctx, W / 2, H * 0.62, 1.15, ['#e11d48', '#2563eb', '#16a34a', '#d97706'][i % 4], SKIN[i % SKIN.length]);
    ctx.fillStyle = ['#e11d48', '#2563eb', '#16a34a', '#d97706'][i % 4];
    ctx.fillRect(W / 2 - 150, H * 0.62 + 20, 300, H); // torso down to the bottom edge
    return c;
}

const cache = new Map();
const get = (key, make) => { let v = cache.get(key); if (!v) { const canvas = make(); v = { canvas, url: null }; cache.set(key, v); } return v; };

/** Slot object for slot index `i`. A <canvas> works anywhere an ImageBitmap does (drawImage, .width/.height). Shared + cached: never close/revoke it. */
export function demoSlot(i, cutout = false) {
    const e = get((cutout ? 'c' : 'p') + (i % 8), () => (cutout ? makeCutout(i) : makePhoto(i)));
    return { bitmap: e.canvas, demo: true, get url() { return (e.url ??= e.canvas.toDataURL(cutout ? 'image/png' : 'image/jpeg', 0.8)); } };
}

/** Image array for the renderer: demo photos for the required slots, demo cutouts for the rest. */
export const demoSources = (required, cutouts = 0) =>
    Array.from({ length: required + cutouts }, (_, i) => demoSlot(i, i >= required).bitmap);
