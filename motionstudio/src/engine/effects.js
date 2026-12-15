// Extra frame effects (CapCut / InShot style). Drawn by renderFrame AFTER the layers, so preview, thumbnails and export all match.
//
// Rules that keep these clean (the old effects were glitchy because they broke them):
//  1. Never draw the canvas onto itself while changing it. We copy the frame to a scratch canvas first ("snapshot"), then draw from the copy.
//  2. Never use `ctx.filter` for looks. Safari / iPhone does not support it. We use blend modes and a down-scale blur instead.
//  3. Sizes are FRACTIONS of the frame (0.03 = 3% of the width), so a thumbnail and a 1080p export look identical. No pixel scaling needed.
//  4. Everything is a pure function of (effect, progress, frame number). The same time always gives the same picture.
import { noise } from './animation';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const rnd = (a, b) => (noise(a, b) + 1) / 2; // 0..1, deterministic
const ID = (g) => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };

// ---------------------------------------------------------------- scratch canvases
const pool = new Map();
function make(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
    return null;
}
/** A reusable canvas of exactly w x h for `slot`. Returns { c, g } or null (tests / very old browsers). */
export function scratch(slot, w, h) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const key = `${slot}:${w}x${h}`;
    let s = pool.get(key);
    if (s === undefined) {
        const c = make(w, h); let g = null;
        try { g = c?.getContext?.('2d') ?? null; } catch { g = null; }
        s = g ? { c, g } : null;
        if (pool.size > 40) pool.clear();
        pool.set(key, s);
    }
    if (s) { ID(s.g); s.g.clearRect(0, 0, w, h); }
    return s;
}
/** Copy of the current frame, safe to read from while the real canvas changes. */
export function snap(ctx, W, H) {
    const s = scratch('snap', W, H);
    if (!s) return ctx.canvas; // last resort: old behaviour
    s.g.drawImage(ctx.canvas, 0, 0, W, H);
    return s.c;
}

// ---------------------------------------------------------------- blur that works everywhere
const HAS_FILTER = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;
/** Draws `src` blurred by about `px` pixels into g. Uses ctx.filter when it exists, a down-scale/up-scale blur otherwise (Safari). */
export function blurInto(g, src, px, W, H) {
    if (px < 0.4) { g.drawImage(src, 0, 0, W, H); return; }
    const m = px * 1.5; // overscan so the soft edge never shows
    if (HAS_FILTER) { g.save(); g.filter = `blur(${px}px)`; g.drawImage(src, -m, -m, W + 2 * m, H + 2 * m); g.restore(); return; }
    const k = Math.max(2, Math.min(32, Math.round(px)));
    const a = scratch('blurA', W / k, H / k); if (!a) { g.drawImage(src, 0, 0, W, H); return; }
    const b = scratch('blurB', W / (k * 2), H / (k * 2));
    a.g.imageSmoothingEnabled = true; a.g.imageSmoothingQuality = 'high'; a.g.drawImage(src, 0, 0, a.c.width, a.c.height);
    let mid = a.c;
    if (b) { b.g.imageSmoothingEnabled = true; b.g.imageSmoothingQuality = 'high'; b.g.drawImage(a.c, 0, 0, b.c.width, b.c.height); mid = b.c; }
    g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(mid, -k, -k, W + 2 * k, H + 2 * k); g.restore(); // overscan by k px: the soft edge of the up-scaled copy falls outside the frame (was a light band at the edges)
}

/** Splits the frame into red / green / blue copies and offsets them. Each channel is isolated on its own canvas, so nothing darkens the others. */
function channels(ctx, src, W, H, ox, oy) {
    const lc = scratch('chan', W, H); if (!lc) return false;
    const z = 1 + 2 * Math.max(Math.abs(ox) / W, Math.abs(oy) / H), dw = W * z, dh = H * z, x0 = (W - dw) / 2, y0 = (H - dh) / 2; // slight overscan: the shifted channels never leave coloured bars at the frame edge
    ctx.save(); ID(ctx); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    for (const [col, dx, dy] of [['#ff0000', -ox, -oy], ['#00ff00', 0, 0], ['#0000ff', ox, oy]]) {
        const g = lc.g; ID(g); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        g.drawImage(src, x0 + dx, y0 + dy, dw, dh);
        g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
        ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(lc.c, 0, 0);
    }
    ctx.restore(); return true;
}

const star = (ctx, x, y, r) => { ctx.beginPath(); ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill(); };

/** Types that are drawn here (renderer calls drawPost for any type it does not draw itself). */
export const POST_TYPES = ['mirror', 'wave', 'zoomblur', 'motionblur', 'vhs', 'chroma', 'filter', 'glow', 'leak', 'strobe', 'flicker', 'hslice', 'iris', 'curtain', 'sparkle', 'confetti', 'filmgrain', 'vignette'];
/** Types that move the camera (handled in animation.js). */
export const CAMERA_TYPES = ['spin', 'swing', 'bounce', 'heartbeat', 'drift', 'flip'];

/**
 * ctx is at identity transform, the frame is already drawn. e = effect, k = strength (intensity x envelope), p = progress 0..1, f = frame number.
 * Returns true if it drew something.
 */
export function drawPost(ctx, e, k, p, f, W, H) {
    const A = clamp01(k);
    switch (e.type) {
        // mirror: h = left half copied to the right, v = top to bottom, quad = both (kaleidoscope), x = right to left
        case 'mirror': {
            if (A < 0.02) return true;
            const mode = e.mode ?? 'h'; let s = snap(ctx, W, H);
            ctx.save(); ctx.globalAlpha = Math.min(1, A * 6);
            if (mode === 'h' || mode === 'quad') { ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); ctx.drawImage(s, 0, 0, W / 2, H, 0, 0, W / 2, H); ctx.restore(); }
            if (mode === 'x') { ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1); ctx.drawImage(s, W / 2, 0, W / 2, H, W / 2, 0, W / 2, H); ctx.restore(); }
            if (mode === 'v' || mode === 'quad') { if (mode === 'quad') { ctx.globalAlpha = 1; s = snap(ctx, W, H); ctx.globalAlpha = Math.min(1, A * 6); } ctx.save(); ctx.translate(0, H); ctx.scale(1, -1); ctx.drawImage(s, 0, 0, W, H / 2, 0, 0, W, H / 2); ctx.restore(); }
            ctx.restore(); return true;
        }
        // wave: rows slide left / right in a sine wave
        case 'wave': {
            const s = snap(ctx, W, H), row = Math.max(2, Math.round(H / 200)), amp = (e.amount ?? 0.03) * W * A, len = (e.length ?? 0.18) * H, sp = (e.speed ?? 2) * Math.PI * 2;
            for (let y = 0; y < H; y += row) {
                const dx = Math.round(Math.sin((y / len) * Math.PI * 2 + p * sp) * amp), h = Math.min(row, H - y);
                ctx.drawImage(s, 0, y, W, h, dx, y, W, h);
                ctx.drawImage(s, 0, y, W, h, dx + (dx > 0 ? -W : W), y, W, h); // wrap so no gap shows
            }
            return true;
        }
        // zoom blur: speed lines streaming out from a point
        case 'zoomblur': {
            if (A < 0.02) return true;
            const s = snap(ctx, W, H), cx = (e.x ?? 0.5) * W, cy = (e.y ?? 0.5) * H, amt = (e.amount ?? 0.18) * A, N = 10;
            ctx.save();
            for (let i = 1; i <= N; i++) { const z = 1 + amt * (i / N); ctx.globalAlpha = 1 / (i + 1); ctx.setTransform(z, 0, 0, z, cx - cx * z, cy - cy * z); ctx.drawImage(s, 0, 0, W, H); }
            ctx.restore(); return true;
        }
        // motion blur: smear along an angle
        case 'motionblur': {
            if (A < 0.02) return true;
            const s = snap(ctx, W, H), a = ((e.angle ?? 0) * Math.PI) / 180, d = (e.amount ?? 0.05) * W * A, N = 10;
            ctx.save();
            for (let i = 1; i <= N; i++) { const o = (i / N - 0.5) * 2 * d; ctx.globalAlpha = 1 / (i + 1); ctx.drawImage(s, Math.cos(a) * o, Math.sin(a) * o, W, H); }
            ctx.restore(); return true;
        }
        // chroma: clean RGB split on the whole frame
        case 'chroma': {
            const s = snap(ctx, W, H), o = (e.amount ?? 0.012) * W * A, a = ((e.angle ?? 0) * Math.PI) / 180;
            channels(ctx, s, W, H, Math.cos(a) * o, Math.sin(a) * o); return true;
        }
        // VHS: colour bleed + rolling tracking band + scanlines + noise bar
        case 'vhs': {
            let s = snap(ctx, W, H); const o = 0.005 * W * Math.max(0.4, A);
            channels(ctx, s, W, H, o, 0);
            s = snap(ctx, W, H);
            const by = ((p * 1.7 + rnd(f, 1) * 0.05) % 1) * H, bh = H * 0.07, dx = noise(f, 2) * W * 0.05 * Math.max(0.4, A);
            ctx.drawImage(s, 0, by, W, bh, dx, by, W, bh);
            ctx.save(); ctx.globalAlpha = 0.22 * Math.max(0.4, A); ctx.fillStyle = '#000';
            const gap = Math.max(2, Math.round(H / 240)) * 2; for (let y = 0; y < H; y += gap) ctx.fillRect(0, y, W, gap / 2);
            ctx.globalAlpha = 0.5 * Math.max(0.4, A); ctx.fillStyle = '#fff'; ctx.fillRect(0, by + bh, W, Math.max(1, H / 400));
            ctx.restore(); return true;
        }
        // filter: colour looks built from blend modes (works in every browser)
        case 'filter': {
            const mode = e.mode ?? 'grayscale';
            ctx.save();
            if (mode === 'grayscale' || mode === 'sepia') {
                ctx.globalAlpha = A; ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, W, H);
                if (mode === 'sepia') { ctx.globalCompositeOperation = 'color'; ctx.globalAlpha = A * 0.55; ctx.fillStyle = '#8a5a2b'; ctx.fillRect(0, 0, W, H); }
            } else if (mode === 'invert') { ctx.globalAlpha = A; ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
            else if (mode === 'hue') { ctx.globalAlpha = A; ctx.globalCompositeOperation = 'hue'; ctx.fillStyle = `hsl(${Math.round(e.hue ?? p * 360)},100%,50%)`; ctx.fillRect(0, 0, W, H); }
            else if (mode === 'vivid') { const s = snap(ctx, W, H); ctx.globalAlpha = A * 0.7; ctx.globalCompositeOperation = 'overlay'; ctx.drawImage(s, 0, 0, W, H); ctx.globalCompositeOperation = 'saturation'; ctx.globalAlpha = A * 0.5; ctx.fillStyle = '#ff2a2a'; ctx.fillRect(0, 0, W, H); }
            else if (mode === 'dark') { ctx.globalAlpha = A * 0.8; ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = e.color ?? '#000'; ctx.fillRect(0, 0, W, H); }
            else if (mode === 'duotone') { // dark colour in the shadows, light colour in the highlights
                ctx.globalAlpha = A; ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, W, H);
                ctx.globalCompositeOperation = 'lighten'; ctx.fillStyle = (e.colors ?? ['#1b0b4d', '#ff4fa3'])[0]; ctx.fillRect(0, 0, W, H);
                ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = (e.colors ?? ['#1b0b4d', '#ff4fa3'])[1]; ctx.fillRect(0, 0, W, H);
            }
            ctx.restore(); return true;
        }
        // glow: soft bloom (dreamy)
        case 'glow': {
            const s = snap(ctx, W, H), b = scratch('glow', W, H); if (!b) return true;
            blurInto(b.g, s, (e.amount ?? 0.03) * W, W, H);
            ctx.save(); ctx.globalCompositeOperation = e.blend ?? 'screen'; ctx.globalAlpha = clamp01(A * (e.alpha ?? 0.7)); ctx.drawImage(b.c, 0, 0); ctx.restore(); return true;
        }
        // light leak: warm blobs of colour drifting across
        case 'leak': {
            const cols = e.colors ?? ['#ff9a3c', '#ff2d6f'];
            ctx.save(); ctx.globalCompositeOperation = 'screen';
            cols.forEach((c, i) => {
                const cx = W * (i ? 1.05 - p * 0.9 : -0.05 + p * 0.9), cy = H * (0.25 + 0.5 * i + 0.1 * Math.sin(p * 5 + i)), r = H * (e.radius ?? 0.7);
                const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.globalAlpha = clamp01(A * (e.alpha ?? 0.85) * (0.85 + 0.15 * noise(f, 40 + i))); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
            });
            ctx.restore(); return true;
        }
        // strobe: hard on / off flashes (rate = frames per flash)
        case 'strobe': {
            const on = Math.floor(f / Math.max(1, Math.round(e.rate ?? 3))) % 2 === 0;
            if (on) { ctx.save(); ctx.globalCompositeOperation = e.blend ?? 'source-over'; ctx.globalAlpha = clamp01(A * (e.alpha ?? 0.85)); ctx.fillStyle = e.color ?? '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
            return true;
        }
        // flicker: random brightness drops like an old projector / bad bulb
        case 'flicker': {
            ctx.save(); ctx.globalAlpha = clamp01(A * (e.alpha ?? 0.75) * rnd(f, 7) * (rnd(f, 8) > 0.45 ? 1 : 0.15)); ctx.fillStyle = e.color ?? '#000'; ctx.fillRect(0, 0, W, H); ctx.restore(); return true;
        }
        // horizontal slices: rows of the frame slide sideways
        case 'hslice': {
            const s = snap(ctx, W, H), n = Math.max(2, Math.min(40, Math.round(e.count ?? 8))), sh = H / n;
            for (let i = 0; i < n; i++) {
                const dx = Math.round((i % 2 ? 1 : -1) * W * (e.amount ?? 0.2) * A), y = Math.floor(i * sh), h = Math.ceil(sh);
                if (!dx) continue;
                ctx.drawImage(s, 0, y, W, h, dx, y, W, h); ctx.drawImage(s, 0, y, W, h, dx + (dx > 0 ? -W : W), y, W, h);
            }
            return true;
        }
        // iris: a circle closes (mode 'out') or opens (mode 'in') on the picture
        case 'iris': {
            const R = Math.hypot(W, H) / 2, t = e.mode === 'in' ? p : 1 - p, r = Math.max(0, R * (1 - Math.pow(1 - t, 2)));
            ctx.save(); ctx.fillStyle = e.color ?? '#000'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc((e.x ?? 0.5) * W, (e.y ?? 0.5) * H, r, 0, Math.PI * 2, true); ctx.fill('evenodd'); ctx.restore(); return true;
        }
        // curtain: two bars close from the sides, then open
        case 'curtain': { // never fully closes by default (cover 0.8), so the preview still shows the picture
            const w = (W / 2) * clamp01(A) * (e.cover ?? 0.8); ctx.save(); ctx.fillStyle = e.color ?? '#000'; ctx.fillRect(0, 0, w, H); ctx.fillRect(W - w, 0, w, H); ctx.restore(); return true;
        }
        // sparkle: twinkling four-point stars
        case 'sparkle': {
            const n = Math.max(1, Math.min(120, Math.round(e.count ?? 28))), seed = e.seed ?? 1;
            ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = e.color ?? '#fff6c8';
            for (let i = 0; i < n; i++) {
                const ph = (p * (e.speed ?? 2) + rnd(i + seed, 3)) % 1, a = Math.sin(Math.PI * ph);
                if (a < 0.05) continue;
                ctx.globalAlpha = clamp01(a * (e.alpha ?? 1)); star(ctx, rnd(i + seed, 1) * W, rnd(i + seed, 2) * H, W * (e.size ?? 0.03) * (0.4 + rnd(i + seed, 4)) * a);
            }
            ctx.restore(); return true;
        }
        // confetti: coloured paper falling
        case 'confetti': {
            const n = Math.max(1, Math.min(200, Math.round(e.count ?? 70))), cols = e.colors ?? ['#ff3d71', '#ffd23f', '#3ddc97', '#4cc9f0', '#b388ff', '#ffffff'];
            ctx.save();
            for (let i = 0; i < n; i++) {
                const sp = 0.9 + rnd(i, 3) * 0.9, y = -H * 0.1 + (p * sp + rnd(i, 2) * 0.35) * H * 1.15 - rnd(i, 5) * H * 0.35, x = rnd(i, 1) * W + Math.sin(p * 6 + i) * W * 0.03;
                if (y < -40 || y > H + 40) continue;
                ctx.globalAlpha = clamp01((1 - p) * 4); ctx.fillStyle = cols[i % cols.length];
                ctx.translate(x, y); ctx.rotate(p * (4 + rnd(i, 6) * 8) + i); ctx.fillRect(-W * 0.012, -W * 0.006, W * 0.024, W * 0.012 * (0.4 + Math.abs(Math.sin(p * 9 + i)))); ctx.setTransform(1, 0, 0, 1, 0, 0);
            }
            ctx.restore(); return true;
        }
        // old film: heavy grain, flicker, dust and a vertical scratch
        case 'filmgrain': {
            ctx.save();
            ctx.globalAlpha = clamp01(A * 0.08 * rnd(f, 9)); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
            const sz = Math.max(1, W / 360);
            for (let i = 0; i < 700; i++) { ctx.globalAlpha = clamp01(A * (0.05 + rnd(f, i + 300) * 0.12)); ctx.fillStyle = rnd(f, i + 900) > 0.5 ? '#fff' : '#000'; ctx.fillRect(rnd(f, i + 1000) * W, rnd(f, i + 2000) * H, sz, sz); }
            if (rnd(f, 11) > 0.55) { ctx.globalAlpha = A * 0.25; ctx.fillStyle = '#fff'; ctx.fillRect(rnd(f, 12) * W, 0, Math.max(1, W / 700), H); }
            ctx.restore(); return true;
        }
        // vignette: dark soft edges
        case 'vignette': {
            const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (e.inner ?? 0.25), W / 2, H / 2, Math.hypot(W, H) * 0.5);
            g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, e.color ?? '#000');
            ctx.save(); ctx.globalAlpha = clamp01(A * (e.alpha ?? 0.9)); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore(); return true;
        }
        default: return false;
    }
}

// ---------------------------------------------------------------- CSS filter fallback (Safari / iPhone has no ctx.filter)
export const FILTER_NATIVE = HAS_FILTER;
const MUL = (a, b) => { // 3x4 colour matrices: rows r,g,b; columns r,g,b,offset. Result = b applied after a.
    const o = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = b[r * 4] * a[c] + b[r * 4 + 1] * a[4 + c] + b[r * 4 + 2] * a[8 + c] + (c === 3 ? b[r * 4 + 3] : 0);
    return o;
};
const num = (v, d) => { const x = parseFloat(v); if (!Number.isFinite(x)) return d; return /%/.test(v) ? x / 100 : x; };
/** Turns a CSS filter string ("contrast(1.1) saturate(1.3) blur(2px)") into { m: 3x4 colour matrix | null, blur: px }. Unknown functions are ignored. */
export function parseFilter(str) {
    let m = null, blur = 0;
    for (const [, name, arg] of String(str).matchAll(/([a-z-]+)\(([^)]*)\)/gi)) {
        let t = null;
        const v = arg.trim();
        if (name === 'blur') { blur += parseFloat(v) || 0; continue; }
        if (name === 'grayscale') { const i = 1 - Math.min(1, num(v, 1)); t = [0.2126 + 0.7874 * i, 0.7152 - 0.7152 * i, 0.0722 - 0.0722 * i, 0, 0.2126 - 0.2126 * i, 0.7152 + 0.2848 * i, 0.0722 - 0.0722 * i, 0, 0.2126 - 0.2126 * i, 0.7152 - 0.7152 * i, 0.0722 + 0.9278 * i, 0]; }
        else if (name === 'sepia') { const i = 1 - Math.min(1, num(v, 1)); t = [0.393 + 0.607 * i, 0.769 - 0.769 * i, 0.189 - 0.189 * i, 0, 0.349 - 0.349 * i, 0.686 + 0.314 * i, 0.168 - 0.168 * i, 0, 0.272 - 0.272 * i, 0.534 - 0.534 * i, 0.131 + 0.869 * i, 0]; }
        else if (name === 'saturate') { const s = num(v, 1); t = [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0]; }
        else if (name === 'hue-rotate') { const a = (parseFloat(v) || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); t = [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0, 0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.140, 0.072 - c * 0.072 - s * 0.283, 0, 0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0]; }
        else if (name === 'brightness') { const b = num(v, 1); t = [b, 0, 0, 0, 0, b, 0, 0, 0, 0, b, 0]; }
        else if (name === 'contrast') { const c = num(v, 1), o = 0.5 - 0.5 * c; t = [c, 0, 0, o, 0, c, 0, o, 0, 0, c, o]; }
        else if (name === 'invert') { const a = Math.min(1, num(v, 1)), k = 1 - 2 * a; t = [k, 0, 0, a, 0, k, 0, a, 0, 0, k, a]; }
        if (t) m = m ? MUL(m, t) : t;
    }
    return { m, blur };
}
/** Applies a 3x4 colour matrix to every pixel of g's canvas (a 2D loop; only used where ctx.filter is missing). */
export function applyColorMatrix(g, W, H, m) {
    let img; try { img = g.getImageData(0, 0, W, H); } catch { return; }
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
        d[i] = (m[0] * r + m[1] * gg + m[2] * b + m[3]) * 255;
        d[i + 1] = (m[4] * r + m[5] * gg + m[6] * b + m[7]) * 255;
        d[i + 2] = (m[8] * r + m[9] * gg + m[10] * b + m[11]) * 255;
    }
    g.putImageData(img, 0, 0);
}
