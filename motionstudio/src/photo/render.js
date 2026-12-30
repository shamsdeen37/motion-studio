import {compose} from './art';
import { GRADIENTS, lookValues } from './presets';
import { drawLayers, prepare } from './edit';
import { tone } from './tone';
import { applyGrade } from './grades';
import {colour} from './selective';
import {arrange} from './layout';
import { frame, pro } from './pro';

export const FRESH = { rot: 0, flip: false, crop: { x: 0, y: 0, w: 1, h: 1 }, filter: 'none', brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, fade: 0, vignette: 0, sharpen: 0, grain: 0, look: null, lookAmount: 100, grad: null, grade: null, tone: {}, enhance: false, hd: false, smooth: 0, curve: [0, 0, 0, 0, 0], hsl: {}, frame: null, collage: null, bgRemoved: false, bgColor: null, strokes: [], layers: [], texts: [] };
// filters saved by the first version of the editor
export const FILTERS = { none: [0, 0, 0, 0], vivid: [0, 15, 40, 0], warm: [4, 0, 8, 22], cool: [0, 4, 0, -22], fade: [14, -22, -18, 6], mono: [0, 10, -100, 0], sepia: [4, 0, -100, 0] };

/** Size of the picture after rotation. */
export const turned = (bmp, s) => (s.rot % 2 ? [bmp.height, bmp.width] : [bmp.width, bmp.height]);
const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

/** Auto levels and gentle white balance, measured from the picture itself. */
function autoEnhance(d) {
    const hist = new Array(256).fill(0), sum = [0, 0, 0], n = d.reduce((c, a, i) => c + (i % 4 === 3 && a ? 1 : 0), 0);
    for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        hist[Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])]++;
        sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2];
    }
    const at = (share) => { let c = 0; for (let v = 0; v < 256; v++) { c += hist[v]; if (c >= n * share) return v; } return 255; };
    const lo = Math.min(at(0.005), 60), hi = Math.max(at(0.995), 190), k = 255 / (hi - lo);
    const grey = (sum[0] + sum[1] + sum[2]) / 3;
    const gain = sum.map(c => 1 + (Math.min(1.2, Math.max(0.85, grey / (c || 1))) - 1) * 0.5);
    for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = clamp((d[i + j] * gain[j] - lo) * k);
}

function sharpen(d, w, h, amount) {
    const src = d.slice(), row = w * 4;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) for (let j = 0, i = (y * w + x) * 4; j < 3; j++) {
        const p = i + j;
        d[p] = clamp(src[p] + amount * (4 * src[p] - src[p - 4] - src[p + 4] - src[p - row] - src[p + row]) / 4);
    }
}

function adjust(ctx, w, h, s) { // pixel maths instead of ctx.filter, which Safari does not support
    const look = s.look ? lookValues(s.look) : {}, amt = (s.lookAmount ?? 100) / 100;
    const old = FILTERS[s.filter] ?? FILTERS.none;
    const val = (key, i) => (s[key] ?? 0) + (look[key] ?? 0) * amt + (old[i] ?? 0);
    const br = val('brightness', 0) * 1.27, k = 1 + val('contrast', 1) / 100, sa = Math.max(0, 1 + val('saturation', 2) / 100);
    const warm = val('warmth', 3), tint = val('tint'), fade = Math.max(0, val('fade')) / 100;
    const enhance = !!s.enhance, sharp = (s.sharpen ?? 0) / 50 + (enhance ? 0.5 : 0), grain = (s.grain ?? 0) * 0.6;
    if (!enhance && !br && k === 1 && sa === 1 && !warm && !tint && !fade && !sharp && !grain && s.filter !== 'sepia') return;
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    if (enhance) autoEnhance(d);
    if (sharp) sharpen(d, w, h, sharp);
    for (let i = 0; i < d.length; i += 4) {
        const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        let r = l + (d[i] - l) * sa, g = l + (d[i + 1] - l) * sa, b = l + (d[i + 2] - l) * sa;
        if (s.filter === 'sepia') { r = l * 1.07 + 20; g = l * 0.89 + 8; b = l * 0.69; }
        const noise = grain ? ((((i * 2654435761) >>> 16) % 101) / 100 - 0.5) * grain : 0;
        const out = [(r - 128) * k + 128 + br + warm + tint / 2 + noise, (g - 128) * k + 128 + br - tint / 2 + noise, (b - 128) * k + 128 + br - warm + tint / 2 + noise];
        for (let j = 0; j < 3; j++) d[i + j] = clamp(out[j]) * (1 - fade * 0.35) + fade * 70;
    }
    ctx.putImageData(img, 0, 0);
}

function overlays(ctx, w, h, s) {
    const g = s.grad, pair = g && GRADIENTS.find(p => p[0] === g.name);
    if (pair) {
        const a = ((g.angle ?? 45) * Math.PI) / 180, dx = (Math.cos(a) * w) / 2, dy = (Math.sin(a) * h) / 2;
        const fill = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
        fill.addColorStop(0, pair[1]); fill.addColorStop(1, pair[2]);
        ctx.save(); ctx.globalCompositeOperation = g.blend; ctx.globalAlpha = g.strength / 100;
        ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h); ctx.restore();
    }
    const v = (s.vignette ?? 0) + (s.look ? (lookValues(s.look).vignette ?? 0) * ((s.lookAmount ?? 100) / 100) : 0);
    if (v > 0) {
        const r = Math.hypot(w, h) / 2, fill = ctx.createRadialGradient(w / 2, h / 2, r * 0.45, w / 2, h / 2, r);
        fill.addColorStop(0, '#0000'); fill.addColorStop(1, `rgba(0,0,0,${Math.min(1, v / 100)})`);
        ctx.fillStyle = fill; ctx.fillRect(0, 0, w, h);
    }
}

/** Draws the edited photo into `cv`, longest side at most `max`. full = ignore the crop (while choosing one). scale > 1 enlarges. */
export function draw(cv, bmp, s, max, full = false, scale = 1, assets = {}) {
    const src = prepare(bmp, s, assets.mask);
    const [W, H] = turned(bmp, s), c = full ? FRESH.crop : s.crop;
    const k = Math.min(scale, max / Math.max(c.w * W, c.h * H));
    cv.width = Math.max(1, Math.round(c.w * W * k)); cv.height = Math.max(1, Math.round(c.h * H * k));
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.save();
    ctx.translate(-c.x * W * k + (W * k) / 2, -c.y * H * k + (H * k) / 2);
    if (s.flip) ctx.scale(-1, 1);
    ctx.rotate((s.rot * Math.PI) / 2);
    const matrix=ctx.getTransform();
    ctx.drawImage(src, (-bmp.width * k) / 2, (-bmp.height * k) / 2, bmp.width * k, bmp.height * k);
    ctx.restore();
    let shape = null; // keeps gradients and vignette off transparent areas
    if (src !== bmp) { shape = document.createElement('canvas'); shape.width = cv.width; shape.height = cv.height; shape.getContext('2d').drawImage(cv, 0, 0); }
    pro(ctx, cv.width, cv.height, s);
    adjust(ctx, cv.width, cv.height, s);
    tone(ctx, cv.width, cv.height, s);
    if (s.grade) { const img = ctx.getImageData(0, 0, cv.width, cv.height); applyGrade(img.data, s.grade); ctx.putImageData(img, 0, 0); }
    overlays(ctx, cv.width, cv.height, s);
    compose(ctx,cv.width,cv.height,s);
    colour(ctx,s,assets.mask,matrix,bmp.width*k,bmp.height*k);
    if (shape) { ctx.save(); ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(shape, 0, 0); ctx.restore(); shape.width = shape.height = 0; }
    if (s.bgColor) { ctx.save(); ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = s.bgColor; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore(); }
    if (full) return;
    if (s.collage) arrange(ctx, cv.width, cv.height, s, assets.images);
    else drawLayers(ctx, cv.width, cv.height, s.layers, assets.images);
    if(s.colours?.All)colour(ctx,{colours:{Photo:s.colours.All}});
    frame(ctx, cv.width, cv.height, s.frame);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const t of s.texts) {
        const size = (t.size / 100) * Math.min(cv.width, cv.height);
        if(t.sticker && t.key){
            const image=assets.images?.[t.key],h=size*t.aspect;
            if(image)ctx.drawImage(image,t.x*cv.width-size/2,t.y*cv.height-h/2,size,h);
            continue;
        }
        ctx.font = `800 ${size}px Inter, "Noto Sans Tamil", system-ui, sans-serif`;
        ctx.lineWidth = size / 10; ctx.strokeStyle = '#0009'; ctx.fillStyle = t.color;
        if (!t.sticker) ctx.strokeText(t.text, t.x * cv.width, t.y * cv.height);
        ctx.fillText(t.text, t.x * cv.width, t.y * cv.height);
    }
}
