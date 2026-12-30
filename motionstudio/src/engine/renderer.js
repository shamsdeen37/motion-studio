import { pathPoint } from './path';
import { maskClip } from './mask';
import { chromaKey, eraseStrokes } from './chroma';
import { cutFrame } from '../video/videoCutout';
import { evaluate, noise, zOf, OVERLAY_Z } from './animation';
import { drawPost, scratch, snap, blurInto, FILTER_NATIVE, parseFilter, applyColorMatrix } from './effects';
const dims = (s) => ({ w: s.videoWidth || s.width, h: s.videoHeight || s.height });
const FALLBACK_FONT = 'Impact, Arial Black, sans-serif';

/** Quadratic bezier point. */

/** Fill style: plain colour, or [top, bottom] vertical gradient spanning the text height. */
function fillFor(ctx, fill, size) {
    if (!Array.isArray(fill)) return fill;
    const g = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
    g.addColorStop(0, fill[0]);
    g.addColorStop(1, fill[1]);
    return g;
}

// Image stickers (layer.kind === 'image', layer.src = data: URI or https URL). Cached; preloadStickers() makes sure they are ready before an export.
const stickerImgs = new Map();
export function primeSticker(src,im){
    if(stickerImgs.size>=64)stickerImgs.delete(stickerImgs.keys().next().value);
    stickerImgs.set(src,{im,ready:Promise.resolve()});
}
function stickerImg(src) {
    let e = stickerImgs.get(src);
    if (!e) { const im = new Image(); e = { im, ready: new Promise(r => { im.onload = im.onerror = r; }) }; im.src = src; stickerImgs.set(src, e); }
    return e.im.complete && e.im.naturalWidth ? e.im : null;
}
export const preloadStickers = (tpl) => Promise.all((tpl.stickerLayers ?? []).filter(l => l.kind === 'image' && l.src).map(l => { stickerImg(l.src); return stickerImgs.get(l.src).ready; }));
function drawHeart(ctx, size, arrow, heart) {
    const s = size / 100;
    ctx.save();
    ctx.scale(s, s);
    // arrow shaft goes behind the heart and slides in with `arrow` (0..1)
    if (arrow > 0.001) {
        ctx.save();
        ctx.translate(-575 * (1 - arrow), 0);
        ctx.rotate(-0.28);
        ctx.strokeStyle = '#e0a526'; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-120, 0); ctx.lineTo(8, 0); ctx.stroke();
        ctx.fillStyle = '#f6f0e0'; // fletching
        for (const o of [0, 16]) { ctx.beginPath(); ctx.moveTo(-120 + o, 0); ctx.lineTo(-142 + o, -14); ctx.lineTo(-116 + o, -3); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(-120 + o, 0); ctx.lineTo(-142 + o, 14); ctx.lineTo(-116 + o, 3); ctx.closePath(); ctx.fill(); }
        ctx.restore();
    }
    if (heart < 0.01) { ctx.restore(); return; }
    ctx.scale(heart, heart);
    ctx.beginPath();
    ctx.moveTo(0, 38);
    ctx.bezierCurveTo(-110, -30, -60, -92, 0, -42);
    ctx.bezierCurveTo(60, -92, 110, -30, 0, 38);
    ctx.closePath();
    const g = ctx.createLinearGradient(-60, -80, 50, 50);
    g.addColorStop(0, '#ff7aa8'); g.addColorStop(1, '#d81b60');
    ctx.shadowColor = 'rgba(120,0,50,0.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
    ctx.fillStyle = g; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; // gloss
    ctx.beginPath(); ctx.ellipse(-34, -38, 16, 9, -0.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
}

/** Background: solid colour, linear gradient (CSS-style angle: 0 = up, 90 = right, 180 = down) or radial gradient (the original, and the default). */
function drawBackground(ctx, b, W, H) {
    if (b.type === 'solid') ctx.fillStyle = b.color ?? '#000000';
    else if (b.type === 'linear') {
        const a = ((b.angle ?? 180) * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a), len = Math.abs(W * dx) + Math.abs(H * dy);
        const g = ctx.createLinearGradient(W / 2 - (dx * len) / 2, H / 2 - (dy * len) / 2, W / 2 + (dx * len) / 2, H / 2 + (dy * len) / 2);
        g.addColorStop(0, b.from ?? '#000000');
        if (b.mid) g.addColorStop(0.5, b.mid);
        g.addColorStop(1, b.to ?? '#000000');
        ctx.fillStyle = g;
    } else {
        const g = ctx.createRadialGradient(W * (b.cx ?? 0.5), H * (b.cy ?? 0.4), 0, W * (b.cx ?? 0.5), H * (b.cy ?? 0.4), H * (b.radius ?? 0.8));
        g.addColorStop(0, b.inner); g.addColorStop(1, b.outer);
        ctx.fillStyle = g;
    }
    ctx.fillRect(0, 0, W, H);
}

/** Outline of one shape inside the box (ox, oy, w, h). */
function shapePath(ctx, type, ox, oy, w, h, r) {
    const cx = ox + w / 2, cy = oy + h / 2;
    ctx.beginPath();
    if (type === 'circle') ctx.ellipse(cx, cy, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
    else if (type === 'triangle') { ctx.moveTo(cx, oy); ctx.lineTo(ox + w, oy + h); ctx.lineTo(ox, oy + h); ctx.closePath(); }
    else if (type === 'diamond') { ctx.moveTo(cx, oy); ctx.lineTo(ox + w, cy); ctx.lineTo(cx, oy + h); ctx.lineTo(ox, cy); ctx.closePath(); }
    else if (type === 'star') {
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? 0.45 : 1, x = cx + Math.cos(a) * k * (w / 2), y = cy + Math.sin(a) * k * (h / 2); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.closePath();
    } else {
        const rr = Math.max(0, Math.min(r ?? 0, Math.abs(w) / 2, Math.abs(h) / 2));
        if (rr < 0.5) ctx.rect(ox, oy, w, h);
        else { ctx.moveTo(ox + rr, oy); ctx.arcTo(ox + w, oy, ox + w, oy + h, rr); ctx.arcTo(ox + w, oy + h, ox, oy + h, rr); ctx.arcTo(ox, oy + h, ox, oy, rr); ctx.arcTo(ox, oy, ox + w, oy, rr); ctx.closePath(); }
    }
}

/** Motion-graphics shapes. (x, y) is the anchor point; the shape grows from `anchor` (center / left / right / top / bottom). */
function drawShapes(ctx, shapes, W, H) {
    for (const s of shapes) {
        const L = s.layer, w = L.w ?? 100, h = L.h ?? 100, sx = s.scale * s.sx, sy = s.scale * s.sy;
        if (Math.abs(sx) < 0.002 || Math.abs(sy) < 0.002) continue;
        const ox = L.anchor === 'left' ? 0 : L.anchor === 'right' ? -w : -w / 2, oy = L.anchor === 'top' ? 0 : L.anchor === 'bottom' ? -h : -h / 2;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, s.opacity));
        ctx.translate((L.x ?? W / 2) + s.x, (L.y ?? H / 2) + s.y);
        ctx.rotate((((L.rotation ?? 0) + s.rot) * Math.PI) / 180);
        ctx.scale(sx, sy);
        ctx.lineJoin = 'round';
        shapePath(ctx, L.shape ?? 'rect', ox, oy, w, h, L.radius);
        if (L.shadow) { ctx.shadowColor = L.shadow.color; ctx.shadowBlur = L.shadow.blur ?? 0; ctx.shadowOffsetX = L.shadow.dx ?? 0; ctx.shadowOffsetY = L.shadow.dy ?? 0; }
        if (L.fill) {
            if (Array.isArray(L.fill)) {
                const g = L.fillDir === 'right' ? ctx.createLinearGradient(ox, 0, ox + w, 0) : ctx.createLinearGradient(0, oy, 0, oy + h);
                g.addColorStop(0, L.fill[0]); g.addColorStop(1, L.fill[1]);
                ctx.fillStyle = g;
            } else ctx.fillStyle = L.fill;
            ctx.fill();
        }
        if ((L.strokeW ?? 0) > 0) { ctx.shadowColor = 'transparent'; ctx.lineWidth = L.strokeW; ctx.strokeStyle = L.stroke ?? '#ffffff'; ctx.stroke(); }
        ctx.restore();
    }
}

/** Scene camera: move (x, y in screen px), rotate, zoom - about the frame centre (whole-screen mode) or the bottom centre (legacy flagged layers). */
function applyScene(ctx, sc, W, H) {
    const py = sc.all ? H / 2 : H;
    ctx.translate(W / 2 + sc.x, py + sc.y);
    if (sc.r) ctx.rotate((sc.r * Math.PI) / 180);
    if (sc.z !== 1) ctx.scale(sc.z, sc.z);
    ctx.translate(-W / 2, -py);
}

/** Draws frame at `time` onto ctx. Shared by preview and export. */
export function renderFrame(ctx, tpl, images, time) {
    const { width: W, height: H } = tpl;
    const st = evaluate(tpl, time);
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    // camera: shake offset, whip tilt, collapse squash
    ctx.translate(W / 2 + st.camera.dx, H / 2 + st.camera.dy);
    if (st.camera.rot) ctx.rotate((st.camera.rot * Math.PI) / 180);
    if (st.camera.zoom !== 1 || st.camera.sx !== 1 || st.camera.sy !== 1) ctx.scale(st.camera.zoom * st.camera.sx, st.camera.zoom * st.camera.sy);
    ctx.translate(-W / 2, -H / 2);
    // optional background
    if (tpl.background) drawBackground(ctx, tpl.background, W, H);
    if (st.scene.all) applyScene(ctx, st.scene, W, H); // whole-screen camera: everything below (photos, text, shapes...) moves with it; background, effects, vignette stay put
    // big tiled text wall (transition) lives behind the people
    for (const { effect, progress } of st.effects) {
        if (effect.type !== 'textwall') continue;
        const size = effect.size ?? 560, a = Math.sin(Math.PI * progress) * (effect.alpha ?? 0.95);
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.rotate(((effect.angle ?? -10) * Math.PI) / 180);
        ctx.globalAlpha = Math.max(0, Math.min(1, a));
        ctx.font = `${effect.weight ?? 900} ${size}px ${effect.font ?? FALLBACK_FONT}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = effect.color ?? '#fff';
        if (effect.blur) ctx.filter = `blur(${effect.blur}px)`;
        const tw = ctx.measureText(effect.text).width + size * 0.15;
        const off = (progress - 0.5) * W * (effect.travel ?? 0.9);
        for (let r = -2; r <= 2; r++)
            for (let c = -2; c <= 2; c++)
                ctx.fillText(effect.text, off * (r % 2 ? -1 : 1) + c * tw, r * size * 0.78);
        ctx.restore();
    }
    const rgb = st.effects.find(e => e.effect.type === 'rgb-split');
    const grade = tpl.grade ?? '';
    const drawPhoto = (im) => {
        let src = im.layer.vid ? (im.layer.cutVideo ? cutFrame(images.video?.(im.layer, time), im.layer.id) : images.video?.(im.layer, time)) : images[im.layer.slot] ?? (im.layer.fallback != null ? images[im.layer.fallback] : null);
        if (!src) return;
        const raw = src, lid = im.layer.id ?? `slot${im.layer.slot}`;
        if (im.layer.chroma) src = chromaKey(src, im.layer.chroma, im.layer.id ?? `slot${im.layer.slot}`, !!im.layer.vid);
        if (im.layer.erase) src = eraseStrokes(src, raw, im.layer.erase, lid, !!im.layer.vid, JSON.stringify(im.layer.chroma ?? null));
        const clipMask = im.layer.mask?.feather > 0 ? null : im.layer.mask; // a feathered mask is applied afterwards
        const { w: fw, h: fh } = dims(src), cr = im.layer.crop, sx = cr ? fw * (cr.l ?? 0) : 0, sy = cr ? fh * (cr.t ?? 0) : 0; // crop = fractions cut from each side
        const w = cr ? Math.max(1, fw * (1 - (cr.l ?? 0) - (cr.r ?? 0))) : fw, h = cr ? Math.max(1, fh * (1 - (cr.t ?? 0) - (cr.b ?? 0))) : fh;
        const odd = Math.abs((im.layer.turn ?? 0) / 90) % 2 === 1, vw = odd ? h : w, vh = odd ? w : h; // size as seen after turning 90°
        const blit = (g, x, y, dw, dh) => (cr ? g.drawImage(src, sx, sy, w, h, x, y, dw, dh) : g.drawImage(src, x, y, dw, dh));
        const bx = im.bx * W, by = im.by * H, bw = im.bw * W, bh = im.bh * H;
        if (bw < 1 || bh < 1) return;
        // Puts the photo in place on g (move, rotate, flip, turn). Afterwards (-w*fill/2, -h*fill/2, w*fill, h*fill) is exactly the photo's own rectangle.
        let pad = 1; // > 1 only while the RGB-split passes are drawn: a little overscan so the shifted channels never leave coloured bars at the edge
        const place = (g, ox, oy, k) => {
            const fit = im.layer.fit === 'contain' ? Math.min : Math.max;
            const fill = (im.layer.fit === 'height' ? bh / vh : fit(bw / vw, bh / vh)) * im.scale * k * pad;
            const cy = im.layer.anchor === 'bottom' ? by + bh - (vh * fill) / 2 : by + bh / 2; // `anchor: 'bottom'` keeps cut-out people standing on the bottom edge of their box while scaling
            g.translate(bx + bw / 2 + im.x + ox, cy + im.y + oy);
            g.rotate((im.rotation * Math.PI) / 180);
            if (im.layer.flipX || im.layer.flipY) g.scale(im.layer.flipX ? -1 : 1, im.layer.flipY ? -1 : 1);
            if (im.layer.turn) g.rotate((im.layer.turn * Math.PI) / 180);
            return fill;
        };
        // Colour washes of a look (teal cast, night blue...) and tints. Painted ONLY on the photo's own rectangle. They used to fill the whole box, so during a
        // slide / push the incoming clip's wash tinted the outgoing clip (and the other way round). Runs after the photo (and after the Safari colour matrix).
        const over = (g, ox = 0, oy = 0, k = 1, alpha = im.opacity, tint = null) => {
            const wash = im.layer.wash && k === 1 && !im.layer.noclip ? [].concat(im.layer.wash) : [];
            if (!wash.length && !tint) return;
            g.save();
            if (!im.layer.noclip) { g.beginPath(); g.rect(bx, by, bw, bh); g.clip(); }
            maskClip(g, clipMask, bx, by, bw, bh);
            const fill = place(g, ox, oy, k), rw = w * fill, rh = h * fill;
            g.filter = 'none'; g.shadowColor = 'transparent';
            if (tint) { g.globalCompositeOperation = 'multiply'; g.fillStyle = tint; g.fillRect(-rw / 2, -rh / 2, rw, rh); }
            for (const x of wash) { g.globalCompositeOperation = x.m ?? 'soft-light'; g.globalAlpha = Math.max(0, Math.min(1, alpha * (x.a ?? 0.3))); g.fillStyle = x.c ?? '#000000'; g.fillRect(-rw / 2, -rh / 2, rw, rh); }
            g.restore();
        };
        const draw = (ox, k, alpha, blur, comp, tint, oy = 0, g = ctx, emu = false) => { // g = the canvas to draw on (the frame, or an offscreen channel pass); emu = already inside the no-ctx.filter fallback
            const fstr = `${grade} ${im.layer.filter ?? ''} ${blur > 0.5 ? `blur(${blur}px)` : ''}`.trim();
            if (!FILTER_NATIVE && !emu && fstr) { // Safari / iPhone: no ctx.filter. Draw the photo alone on an offscreen canvas, apply the same colour maths by hand, then paste it.
                const lc = scratch('emu', W, H), pf = parseFilter(fstr);
                if (lc && (pf.m || pf.blur > 0.4)) {
                    lc.g.setTransform(g.getTransform()); draw(ox, k, alpha, 0, comp, tint, oy, lc.g, true);
                    lc.g.setTransform(1, 0, 0, 1, 0, 0); if (pf.m) applyColorMatrix(lc.g, W, H, pf.m);
                    let out = lc.c; if (pf.blur > 0.4) { const b2 = scratch('emu2', W, H); if (b2) { blurInto(b2.g, lc.c, pf.blur, W, H); out = b2.c; } }
                    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = comp || im.layer.blend || 'source-over'; g.drawImage(out, 0, 0); g.restore(); over(g); return;
                }
            }
            g.save();
            if (!im.layer.noclip) { g.beginPath(); g.rect(bx, by, bw, bh); g.clip(); }
            maskClip(g, clipMask, bx, by, bw, bh);
            g.globalAlpha = alpha;
            if (comp || im.layer.blend) g.globalCompositeOperation = comp || im.layer.blend;
            const back = im.layer.back; // what shows behind a photo that does not fill its box
            if (back && k === 1 && !comp) {
                if (back.type === 'blur') { const cf = Math.max(bw / w, bh / h) * 1.2; g.save(); if (FILTER_NATIVE) g.filter = `blur(${back.amount ?? 40}px) brightness(${back.dim ?? 0.8})`; blit(g, bx + bw / 2 - (w * cf) / 2, by + bh / 2 - (h * cf) / 2, w * cf, h * cf); if (!FILTER_NATIVE) { g.globalAlpha = 1 - (back.dim ?? 0.8); g.fillStyle = '#000'; g.fillRect(bx, by, bw, bh); } g.restore(); }
                else if (back.type === 'color') { g.fillStyle = back.color ?? '#000000'; g.fillRect(bx, by, bw, bh); }
                else if (back.type === 'gradient') { const gr = g.createLinearGradient(0, by, 0, by + bh); gr.addColorStop(0, back.from ?? '#000000'); gr.addColorStop(1, back.to ?? '#000000'); g.fillStyle = gr; g.fillRect(bx, by, bw, bh); }
            }
            if (fstr && FILTER_NATIVE) g.filter = fstr;
            if (im.layer.glow) { g.shadowColor = im.layer.glowColor ?? '#ffffff'; g.shadowBlur = im.layer.glow; }
            const fill = place(g, ox, oy, k);
            blit(g, (-w * fill) / 2, (-h * fill) / 2, w * fill, h * fill);
            g.restore();
            if (!emu) over(g, ox, oy, k, alpha, tint);
        };
        ctx.save();
        if (im.layer.scene && !st.scene.all) applyScene(ctx, st.scene, W, H);
        if (im.echo > 0.01) draw(0, 1.35, im.echo * im.opacity, 10);
        if (rgb) {
            // Each colour channel is drawn on its own offscreen canvas and added to the frame. (The old version multiplied a colour over the WHOLE frame, which wiped out the other channels and made the effect look broken.)
            const o = (rgb.effect.amount ?? 18) * rgb.intensity, ang = ((rgb.effect.angle ?? 0) * Math.PI) / 180, ox = Math.cos(ang) * o, oy = Math.sin(ang) * o, lc = scratch('rgbpass', W, H);
            if (lc) {
                pad = 1 + 2 * Math.max(Math.abs(ox) / W, Math.abs(oy) / H);
                const cam = ctx.getTransform ? ctx.getTransform() : null;
                for (const [col, dx, dy] of [['#ff0000', -ox, -oy], ['#00ff00', 0, 0], ['#0000ff', ox, oy]]) {
                    const g = lc.g; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
                    if (cam) g.setTransform(cam);
                    draw(dx, 1, im.opacity, im.blur, null, null, dy, g);
                    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
                    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(lc.c, 0, 0); ctx.restore();
                }
                pad = 1;
            } else draw(0, 1, im.opacity, im.blur);
        } else draw(0, 1, im.opacity, im.blur);
        ctx.restore();
    };
    // sweeping curved lines
    const drawLine = ({ layer, head, tail, opacity }) => {
        const pts = (layer.path ?? []).map(([x, y]) => [x * W, y * H]);
        const a = Math.min(head, tail), b = Math.max(head, tail);
        if (b - a < 0.002 || pts.length < 2) return;
        ctx.save();
        ctx.globalAlpha = opacity;
        ctx.strokeStyle = layer.color ?? '#fff';
        ctx.lineWidth = layer.width ?? 3;
        ctx.lineCap = 'round';
        ctx.shadowColor = layer.color ?? '#fff'; ctx.shadowBlur = 6;
        ctx.beginPath();
        const n = 48 * Math.max(1, pts.length - 2);
        for (let i = 0; i <= n; i++) { const [x, y] = pathPoint(pts, a + ((b - a) * i) / n); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
        ctx.restore();
    };
    // procedural stickers
    const drawSticker = (s) => {
        if (!['heart', 'image', 'emoji'].includes(s.layer.kind)) return;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, s.opacity));
        ctx.translate(s.layer.x + s.x, s.layer.y + s.y);
        ctx.rotate(((s.layer.angle ?? 0) + s.rotation) * Math.PI / 180);
        ctx.scale(s.scale, s.scale);
        if (s.layer.kind === 'image') { const im = stickerImg(s.layer.src), w = s.layer.size ?? 300, h = w * (s.layer.aspect ?? (im ? im.naturalHeight / im.naturalWidth : 1)); if (im) ctx.drawImage(im, -w / 2, -h / 2, w, h); }
        else if (s.layer.kind === 'emoji') { ctx.font = `${s.layer.size ?? 200}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.layer.emoji ?? '', 0, 0); }
        else drawHeart(ctx, s.layer.size ?? 150, s.arrow, s.heart);
        ctx.restore();
    };
    // Every visible layer goes into ONE list and is drawn back -> front by its `z` (see zOf in animation.js).
    // Ties: photos, lines, stickers, shapes, then text; after that, the order inside the layer list.
    const items = [];
    const add = (kind, rank, list, run) => list.forEach((x, i) => items.push({ z: zOf(x.layer, kind), rank, i, run: () => run(x) }));
    // feathered mask: draw the layer alone, fade its edges with a blurred copy of the shape, then paste it
    const drawImageLayer = (im) => {
        const m = im.layer.mask;
        if (!(m?.feather > 0)) return drawPhoto(im);
        const a = scratch('feather-a', W, H), shape = scratch('feather-m', W, H), soft = scratch('feather-s', W, H);
        if (!a || !shape || !soft) return drawPhoto(im);
        const main = ctx, cam = main.getTransform();
        for (const x of [a, shape, soft]) { x.g.setTransform(1, 0, 0, 1, 0, 0); x.g.globalCompositeOperation = 'source-over'; x.g.clearRect(0, 0, W, H); }
        a.g.setTransform(cam);
        ctx = a.g; drawPhoto(im); ctx = main;
        const bx = im.bx * W, by = im.by * H, bw = im.bw * W, bh = im.bh * H;
        shape.g.save(); shape.g.setTransform(cam); maskClip(shape.g, m, bx, by, bw, bh); shape.g.fillStyle = '#fff'; shape.g.fillRect(bx, by, bw, bh); shape.g.restore();
        blurInto(soft.g, shape.c, m.feather * Math.min(bw, bh) * 0.15, W, H);
        a.g.setTransform(1, 0, 0, 1, 0, 0); a.g.globalCompositeOperation = 'destination-in'; a.g.drawImage(soft.c, 0, 0);
        main.save(); main.setTransform(1, 0, 0, 1, 0, 0); main.globalCompositeOperation = im.layer.blend ?? 'source-over'; main.drawImage(a.c, 0, 0); main.restore();
    };
    add('image', 0, st.images, drawImageLayer);
    add('line', 1, st.lines, drawLine);
    add('sticker', 2, st.stickers, drawSticker);
    add('shape', 3, st.shapes, (s) => drawShapes(ctx, [s], W, H));
    add('text', 4, st.texts, (t) => drawTexts(ctx, [t], W));
    items.sort((p, q) => p.z - q.z || p.rank - q.rank || p.i - q.i);
    for (const it of items) if (it.z < OVERLAY_Z) it.run();
    ctx.restore();
    const f = Math.floor(time * tpl.fps);
    for (const { effect, intensity, progress } of st.effects) {
        if (effect.type === 'fade') { // mode 'out' (default): fades to a colour; 'in': starts on the colour and clears
            ctx.fillStyle = effect.color ?? '#000'; ctx.globalAlpha = Math.max(0, Math.min(1, effect.mode === 'in' ? 1 - progress : progress)); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; continue;
        }
        if (effect.type === 'flash') {
            ctx.save();
            if (effect.blend) ctx.globalCompositeOperation = effect.blend; // e.g. 'screen', 'lighter', 'overlay'
            ctx.fillStyle = effect.color ?? '#fff';
            ctx.globalAlpha = Math.max(0, Math.min(1, intensity));
            ctx.fillRect(0, 0, W, H);
            ctx.restore();
        }
        // vertical slices: strips of the frame slide apart (alternating up / down) and settle back
        else if (effect.type === 'vslice') {
            const n = Math.max(2, Math.min(40, Math.round(effect.count ?? 6))), sw = W / n, vs = snap(ctx, W, H);
            for (let i = 0; i < n; i++) {
                const dy = Math.round((i % 2 ? 1 : -1) * H * (effect.amount ?? 0.25) * intensity), x = Math.floor(i * sw), w = Math.ceil(sw);
                if (!dy) continue;
                ctx.drawImage(vs, x, 0, w, H, x, dy, w, H);
                if (effect.color) { ctx.fillStyle = effect.color; ctx.fillRect(x, dy > 0 ? 0 : H + dy, w, Math.abs(dy)); } // gap colour only if asked for; by default the strip wraps round, so no black holes
                else ctx.drawImage(vs, x, 0, w, H, x, dy + (dy > 0 ? -H : H), w, H);
            }
        }
        // spotlight: darkens everything outside a soft circle; x, y and radius are fractions of the frame
        else if (effect.type === 'spotlight') {
            const cx = (effect.x ?? 0.5) * W, cy = (effect.y ?? 0.45) * H, r = (effect.radius ?? 0.35) * Math.min(W, H), soft = effect.softness ?? 1.5;
            const g = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * Math.max(0.7, soft));
            g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, effect.color ?? '#000');
            ctx.fillStyle = g;
            ctx.globalAlpha = Math.max(0, Math.min(1, (effect.intensity ?? 0.8) * Math.min(1, progress * 6, (1 - progress) * 6)));
            ctx.fillRect(0, 0, W, H);
            ctx.globalAlpha = 1;
        }
        else if (effect.type === 'glitch') {
            const n = Math.max(1, Math.min(40, Math.round(effect.slices ?? 6))), gs = snap(ctx, W, H);
            for (let i = 0; i < n; i++) {
                const y = Math.floor(((noise(f, i) + 1) / 2) * H), sh = 20 + Math.floor(((noise(f, i + 9) + 1) / 2) * (effect.maxHeight ?? 80));
                const dx = noise(f, i + 20) * (effect.shift ?? 60) * intensity;
                ctx.drawImage(gs, 0, y, W, sh, dx, y, W, sh); ctx.drawImage(gs, 0, y, W, sh, dx + (dx > 0 ? -W : W), y, W, sh); // from a copy, wrapped: no self-draw, no gaps
            }
        }
        // whole-frame blur (amount = px at intensity 1)
        else if (effect.type === 'blur') {
            const px = (effect.amount ?? 14) * intensity;
            if (px > 0.3) blurInto(ctx, snap(ctx, W, H), px, W, H); // blurred copy REPLACES the frame (before, it was drawn over the sharp one = ghosting)
        }
        // pixelate: block size in px at intensity 1
        else if (effect.type === 'pixelate') {
            const b = Math.max(1, Math.round((effect.size ?? 28) * intensity));
            if (b > 1) { const sw = Math.max(1, Math.ceil(W / b)), sh = Math.max(1, Math.ceil(H / b)), t = scratch('pix', sw, sh); ctx.save(); ctx.imageSmoothingEnabled = false; if (t) { t.g.drawImage(ctx.canvas, 0, 0, W, H, 0, 0, sw, sh); ctx.drawImage(t.c, 0, 0, sw, sh, 0, 0, W, H); } ctx.restore(); }
        }
        // scanlines (CRT / VHS look)
        else if (effect.type === 'scanlines') {
            const gap = Math.max(2, Math.round(effect.gap ?? 4));
            ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, intensity * (effect.alpha ?? 0.35))); ctx.fillStyle = effect.color ?? '#000';
            for (let y = 0; y < H; y += gap) ctx.fillRect(0, y, W, Math.max(1, gap / 2));
            ctx.restore();
        }
        // cinema bars slide in from top and bottom
        else if (effect.type === 'letterbox') {
            const bar = H * (effect.bar ?? 0.12) * Math.min(1, intensity);
            ctx.fillStyle = effect.color ?? '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
        }
        // colour wash with any blend mode
        else if (effect.type === 'tint') {
            ctx.save(); ctx.globalCompositeOperation = effect.blend ?? 'overlay'; ctx.globalAlpha = Math.max(0, Math.min(1, intensity)); ctx.fillStyle = effect.color ?? '#ff3366'; ctx.fillRect(0, 0, W, H); ctx.restore();
        }
        else drawPost(ctx, effect, intensity, progress, f, W, H); // the big effects pack (effects.js)
    }
    // persistent look: vignette + grain
    const vig = tpl.vignette ?? 0.55;
    if (vig > 0) {
        const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, `rgba(0,0,0,${vig})`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
    }
    if (tpl.grain !== 0)
        for (let i = 0; i < 400; i++) {
            ctx.fillStyle = `rgba(255,255,255,${0.04 + ((noise(f, i + 50) + 1) / 2) * 0.06})`;
            ctx.fillRect(((noise(f, i + 100) + 1) / 2) * W, ((noise(f, i + 200) + 1) / 2) * H, 3, 3);
        }
    ctx.save();
    if (st.scene.all) applyScene(ctx, st.scene, W, H); // text drawn above the effects follows the camera too
    for (const it of items) if (it.z >= OVERLAY_Z) it.run(); // overlay band: above effects, vignette and grain (text by default)
    ctx.restore();
}

const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const gCache = new Map();
/** First `frac` of the text, cut on grapheme boundaries so Tamil/Indic clusters are never split mid-character. */
function revealChars(text, frac) {
    let g = gCache.get(text);
    if (!g) { g = SEG ? Array.from(SEG.segment(text), x => x.segment) : Array.from(text); if (gCache.size > 200) gCache.clear(); gCache.set(text, g); }
    return g.slice(0, Math.ceil(g.length * frac)).join('');
}

function drawTexts(ctx, texts, W) {
    for (const t of texts) {
        const { layer, progress } = t;
        ctx.save();
        const family = layer.font ? `${layer.font}, ${FALLBACK_FONT}` : FALLBACK_FONT;
        ctx.font = `${layer.weight ?? 900} ${layer.size}px ${family}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (layer.font) ctx.lineJoin = 'round';
        ctx.lineWidth = layer.strokeW ?? layer.size / 14;
        ctx.strokeStyle = layer.stroke ?? '#000';
        const shown = layer.reveal === 'chars' ? revealChars(layer.text, Math.min(1, progress * 3)) : layer.text;
        const fade = layer.reveal === 'fade' ? Math.min(1, progress * 4) : 1;
        ctx.globalAlpha = Math.max(0, Math.min(1, fade * t.opacity));
        ctx.translate((layer.x ?? W / 2) + t.dx + t.tx, layer.y + t.dy + t.ty);
        ctx.rotate((((layer.rotation ?? 0) + t.rot) * Math.PI) / 180);
        if (layer.skew) ctx.transform(1, 0, layer.skew, 1, 0, 0);
        if (t.scale !== 1) ctx.scale(t.scale, t.scale);
        if (layer.box?.color) { // background box behind the text
            const b = layer.box, w = ctx.measureText(layer.text ?? '').width, pad = b.pad ?? 20, h = layer.size * 1.15, ga = ctx.globalAlpha;
            ctx.globalAlpha = ga * (b.alpha ?? 1); ctx.fillStyle = b.color; ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(-w / 2 - pad, -h / 2 - pad / 2, w + pad * 2, h + pad, Math.min(b.radius ?? 16, (h + pad) / 2)); else ctx.rect(-w / 2 - pad, -h / 2 - pad / 2, w + pad * 2, h + pad);
            ctx.fill(); ctx.globalAlpha = ga;
        }
        if (layer.shadow) { ctx.shadowColor = layer.shadow.color; ctx.shadowBlur = layer.shadow.blur ?? 0; ctx.shadowOffsetX = layer.shadow.dx ?? 0; ctx.shadowOffsetY = layer.shadow.dy ?? 0; }
        // 3D extrusion: stack offset copies behind the face
        if (layer.extrude) {
            const { color, depth, dx = -1, dy = 1 } = layer.extrude;
            ctx.fillStyle = color; ctx.strokeStyle = color;
            for (let i = depth; i >= 1; i--) { ctx.strokeText(shown, dx * i, dy * i); ctx.fillText(shown, dx * i, dy * i); }
            ctx.shadowColor = 'transparent';
            ctx.strokeStyle = layer.stroke ?? '#000';
        }
        ctx.fillStyle = fillFor(ctx, layer.fill ?? layer.color, layer.size);
        if ((layer.strokeW ?? 1) > 0) ctx.strokeText(shown, 0, 0);
        ctx.fillText(shown, 0, 0);
        ctx.restore();
    }
}
