import { evaluate, noise } from './animation';
const dims = (s) => ({ w: s.videoWidth || s.width, h: s.videoHeight || s.height });
const FALLBACK_FONT = 'Impact, Arial Black, sans-serif';

/** Quadratic bezier point. */
const qb = (p0, p1, p2, t) => {
    const u = 1 - t;
    return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]];
};

/** Fill style: plain colour, or [top, bottom] vertical gradient spanning the text height. */
function fillFor(ctx, fill, size) {
    if (!Array.isArray(fill)) return fill;
    const g = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
    g.addColorStop(0, fill[0]);
    g.addColorStop(1, fill[1]);
    return g;
}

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
    if (st.camera.sy !== 1) ctx.scale(1, st.camera.sy);
    ctx.translate(-W / 2, -H / 2);
    // optional background
    if (tpl.background) drawBackground(ctx, tpl.background, W, H);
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
    drawShapes(ctx, st.shapes.filter(s => s.layer.behind), W, H); // shapes that sit behind the photos
    // text that sits behind the people
    drawTexts(ctx, st.texts.filter(t => t.layer.behind), W);
    const rgb = st.effects.find(e => e.effect.type === 'rgb-split');
    const grade = tpl.grade ?? '';
    for (const im of st.images) {
        const src = im.layer.vid ? images.video?.(im.layer, time) : images[im.layer.slot] ?? (im.layer.fallback != null ? images[im.layer.fallback] : null);
        if (!src) continue;
        const { w, h } = dims(src);
        const bx = im.bx * W, by = im.by * H, bw = im.bw * W, bh = im.bh * H;
        if (bw < 1 || bh < 1) continue;
        const draw = (ox, k, alpha, blur, comp, tint) => {
            ctx.save();
            if (!im.layer.noclip) { ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.clip(); }
            ctx.globalAlpha = alpha;
            if (comp) ctx.globalCompositeOperation = comp;
            const f = `${grade} ${im.layer.filter ?? ''} ${blur > 0.5 ? `blur(${blur}px)` : ''}`.trim();
            if (f) ctx.filter = f;
            const fit = im.layer.fit === 'contain' ? Math.min : Math.max;
            const fill = (im.layer.fit === 'height' ? bh / h : fit(bw / w, bh / h)) * im.scale * k;
            if (im.layer.glow) { ctx.shadowColor = im.layer.glowColor ?? '#ffffff'; ctx.shadowBlur = im.layer.glow; }
            // `anchor: 'bottom'` keeps cut-out people standing on the bottom edge of their box while scaling
            const cy = im.layer.anchor === 'bottom' ? by + bh - (h * fill) / 2 : by + bh / 2;
            ctx.translate(bx + bw / 2 + im.x + ox, cy + im.y);
            ctx.rotate((im.rotation * Math.PI) / 180);
            ctx.drawImage(src, (-w * fill) / 2, (-h * fill) / 2, w * fill, h * fill);
            if (tint) { ctx.filter = 'none'; ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = tint; ctx.fillRect(-W, -H, W * 2, H * 2); }
            ctx.restore();
        };
        ctx.save();
        if (im.layer.scene) { ctx.translate(W / 2 + st.scene.x, H + st.scene.y); ctx.scale(st.scene.z, st.scene.z); ctx.translate(-W / 2, -H); }
        if (im.echo > 0.01) draw(0, 1.35, im.echo * im.opacity, 10);
        if (rgb) {
            const o = 18 * rgb.intensity;
            draw(-o, 1, im.opacity, im.blur, 'lighter', '#ff0000'); draw(0, 1, im.opacity, im.blur, 'lighter', '#00ff00'); draw(o, 1, im.opacity, im.blur, 'lighter', '#0000ff');
        } else draw(0, 1, im.opacity, im.blur);
        ctx.restore();
    }
    // sweeping curved lines
    for (const { layer, head, tail, opacity } of st.lines) {
        const [p0, p1, p2] = layer.path.map(([x, y]) => [x * W, y * H]);
        const a = Math.min(head, tail), b = Math.max(head, tail);
        if (b - a < 0.002) continue;
        ctx.save();
        ctx.globalAlpha = opacity;
        ctx.strokeStyle = layer.color ?? '#fff';
        ctx.lineWidth = layer.width ?? 3;
        ctx.lineCap = 'round';
        ctx.shadowColor = layer.color ?? '#fff'; ctx.shadowBlur = 6;
        ctx.beginPath();
        const n = 48;
        for (let i = 0; i <= n; i++) { const [x, y] = qb(p0, p1, p2, a + ((b - a) * i) / n); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
        ctx.restore();
    }
    // procedural stickers
    for (const s of st.stickers) {
        if (s.layer.kind !== 'heart') continue;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, s.opacity));
        ctx.translate(s.layer.x + s.x, s.layer.y + s.y);
        ctx.rotate(((s.layer.angle ?? 0) + s.rotation) * Math.PI / 180);
        ctx.scale(s.scale, s.scale);
        drawHeart(ctx, s.layer.size ?? 150, s.arrow, s.heart);
        ctx.restore();
    }
    drawShapes(ctx, st.shapes.filter(s => !s.layer.behind), W, H); // motion-graphics shapes: above photos, below text
    ctx.restore();
    const f = Math.floor(time * tpl.fps);
    for (const { effect, intensity, progress } of st.effects) {
        if (effect.type === 'fade') { ctx.fillStyle = '#000'; ctx.globalAlpha = progress; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; continue; }
        if (effect.type === 'flash') {
            ctx.fillStyle = effect.color ?? '#fff';
            ctx.globalAlpha = Math.min(1, intensity);
            ctx.fillRect(0, 0, W, H);
            ctx.globalAlpha = 1;
        }
        // vertical slices: strips of the frame slide apart (alternating up / down) and settle back
        else if (effect.type === 'vslice') {
            const n = Math.max(2, Math.min(40, Math.round(effect.count ?? 6))), sw = W / n;
            for (let i = 0; i < n; i++) {
                const dy = Math.round((i % 2 ? 1 : -1) * H * 0.25 * intensity), x = Math.floor(i * sw), w = Math.ceil(sw);
                if (!dy) continue;
                ctx.drawImage(ctx.canvas, x, 0, w, H, x, dy, w, H);
                ctx.fillStyle = '#000';
                ctx.fillRect(x, dy > 0 ? 0 : H + dy, w, Math.abs(dy));
            }
        }
        // spotlight: darkens everything outside a soft circle; x, y and radius are fractions of the frame
        else if (effect.type === 'spotlight') {
            const cx = (effect.x ?? 0.5) * W, cy = (effect.y ?? 0.45) * H, r = (effect.radius ?? 0.35) * Math.min(W, H);
            const g = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 1.5);
            g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000');
            ctx.fillStyle = g;
            ctx.globalAlpha = Math.max(0, Math.min(1, (effect.intensity ?? 0.8) * Math.min(1, progress * 6, (1 - progress) * 6)));
            ctx.fillRect(0, 0, W, H);
            ctx.globalAlpha = 1;
        }
        else if (effect.type === 'glitch') {
            for (let i = 0; i < 6; i++) {
                const y = Math.floor(((noise(f, i) + 1) / 2) * H), sh = 20 + Math.floor(((noise(f, i + 9) + 1) / 2) * 80);
                const dx = noise(f, i + 20) * 60 * intensity;
                ctx.drawImage(ctx.canvas, 0, y, W, sh, dx, y, W, sh);
            }
        }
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
    drawTexts(ctx, st.texts.filter(t => !t.layer.behind), W);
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
