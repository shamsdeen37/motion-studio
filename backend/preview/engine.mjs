// web/src/engine/path.js
function pathPoint(p, t) {
  const n = p.length;
  if (n === 1) return p[0];
  if (n === 2) return [p[0][0] + (p[1][0] - p[0][0]) * t, p[0][1] + (p[1][1] - p[0][1]) * t];
  const segs = n - 2, i = Math.min(segs - 1, Math.max(0, Math.floor(t * segs))), v = t * segs - i, u = 1 - v;
  const mid = (a2, b2) => [(a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2];
  const a = i === 0 ? p[0] : mid(p[i], p[i + 1]), c = p[i + 1], b = i === segs - 1 ? p[n - 1] : mid(p[i + 1], p[i + 2]);
  return [u * u * a[0] + 2 * u * v * c[0] + v * v * b[0], u * u * a[1] + 2 * u * v * c[1] + v * v * b[1]];
}

// web/src/engine/mask.js
function maskClip(g, m, bx, by, bw, bh) {
  if (!m?.shape) return;
  const r = Math.min(bw, bh) / 2 * (m.size ?? 0.8), cx = bx + bw * (0.5 + (m.x ?? 0)), cy = by + bh * (0.5 + (m.y ?? 0));
  g.beginPath();
  if (m.invert) g.rect(bx, by, bw, bh);
  const before = g.getTransform();
  g.translate(cx, cy);
  g.rotate((m.rot ?? 0) * Math.PI / 180);
  g.scale(m.w ?? 1, m.h ?? 1);
  g.translate(-cx, -cy);
  if (m.shape === "circle") {
    g.moveTo(cx + r, cy);
    g.arc(cx, cy, r, 0, Math.PI * 2);
  } else if (m.shape === "square") g.rect(cx - r, cy - r, r * 2, r * 2);
  else if (m.shape === "band") g.rect(bx, cy - r / 2, bw, r);
  else if (m.shape === "rounded") {
    const k = r * (m.round ?? 0.3);
    g.moveTo(cx - r + k, cy - r);
    g.arcTo(cx + r, cy - r, cx + r, cy + r, k);
    g.arcTo(cx + r, cy + r, cx - r, cy + r, k);
    g.arcTo(cx - r, cy + r, cx - r, cy - r, k);
    g.arcTo(cx - r, cy - r, cx + r, cy - r, k);
  } else if (m.shape === "heart") {
    g.moveTo(cx, cy + r);
    g.bezierCurveTo(cx - r * 1.6, cy, cx - r * 0.9, cy - r * 1.2, cx, cy - r * 0.45);
    g.bezierCurveTo(cx + r * 0.9, cy - r * 1.2, cx + r * 1.6, cy, cx, cy + r);
  } else if (m.shape === "diamond") {
    g.moveTo(cx, cy - r);
    g.lineTo(cx + r, cy);
    g.lineTo(cx, cy + r);
    g.lineTo(cx - r, cy);
  } else if (m.shape === "split") g.rect(cx - (bw + bh) * 2, cy, (bw + bh) * 4, (bw + bh) * 2);
  else for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? r * 0.45 : r;
    g[i ? "lineTo" : "moveTo"](cx + d * Math.cos(a), cy + d * Math.sin(a));
  }
  g.closePath();
  g.setTransform(before);
  g.clip(m.invert ? "evenodd" : "nonzero");
}

// web/src/engine/chroma.js
var cache = /* @__PURE__ */ new Map();
var cbcr = (r, g, b) => [-0.169 * r - 0.331 * g + 0.5 * b, 0.5 * r - 0.419 * g - 0.081 * b];
function chromaKey(src, ck, id, live) {
  const sw = src.videoWidth || src.width, sh = src.videoHeight || src.height;
  const sig = `${ck.color}|${ck.tolerance}|${ck.soft}`, hit = cache.get(id);
  if (!live && hit?.src === src && hit.sig === sig) return hit.c;
  const k = Math.min(1, 1280 / Math.max(sw, sh)), w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
  const c = hit?.c ?? document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return src;
  g.drawImage(src, 0, 0, w, h);
  const img = g.getImageData(0, 0, w, h), d = img.data, hex = parseInt((ck.color ?? "#00ff00").slice(1), 16);
  const [kb, kr] = cbcr(hex >> 16, hex >> 8 & 255, hex & 255), lo = (ck.tolerance ?? 0.3) * 180, range = Math.max(1, (ck.soft ?? 0.1) * 180);
  for (let i = 0; i < d.length; i += 4) {
    const [b, r] = cbcr(d[i], d[i + 1], d[i + 2]), a = (Math.hypot(b - kb, r - kr) - lo) / range;
    if (a < 1) d[i + 3] *= Math.max(0, a);
  }
  g.putImageData(img, 0, 0);
  cache.set(id, { src, sig, c });
  return c;
}
var brushed = /* @__PURE__ */ new Map();
function eraseStrokes(pic, original, strokes, id, live, sig = "") {
  const key = sig + JSON.stringify(strokes), hit = brushed.get(id);
  if (!live && hit?.original === original && hit.key === key) return hit.c;
  const sw = pic.videoWidth || pic.naturalWidth || pic.width, sh = pic.videoHeight || pic.naturalHeight || pic.height;
  const k = Math.min(1, 1280 / Math.max(sw, sh)), c = hit?.c ?? document.createElement("canvas");
  c.width = Math.max(1, Math.round(sw * k));
  c.height = Math.max(1, Math.round(sh * k));
  const g = c.getContext("2d");
  if (!g) return pic;
  g.drawImage(pic, 0, 0, c.width, c.height);
  const full = document.createElement("canvas");
  full.width = c.width;
  full.height = c.height;
  full.getContext("2d").drawImage(original, 0, 0, c.width, c.height);
  const back = g.createPattern(full, "no-repeat");
  g.lineCap = g.lineJoin = "round";
  for (const s of strokes) {
    g.globalCompositeOperation = s.restore ? "source-over" : "destination-out";
    g.strokeStyle = s.restore ? back : "#000";
    g.lineWidth = s.r * 2 * c.width;
    g.beginPath();
    s.pts.forEach(([x, y], i) => i ? g.lineTo(x * c.width, y * c.height) : g.moveTo(x * c.width, y * c.height));
    g.lineTo(s.pts.at(-1)[0] * c.width + 0.01, s.pts.at(-1)[1] * c.height);
    g.stroke();
  }
  g.globalCompositeOperation = "source-over";
  brushed.set(id, { original, key, c });
  return c;
}

// web/src/video/videoCutout.js
var WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
var MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";
var segmenter = null;
var loading = null;
var out = /* @__PURE__ */ new Map();
function loadVideoCutout() {
  return loading ??= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const files = await FilesetResolver.forVisionTasks(WASM);
    segmenter = await ImageSegmenter.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: "IMAGE", outputConfidenceMasks: true, outputCategoryMask: false });
  })().catch((e) => {
    loading = null;
    throw e;
  });
}
function cutFrame(source, id) {
  if (!source) return source;
  if (!segmenter) {
    loadVideoCutout().catch(() => {
    });
    return source;
  }
  const sw = source.videoWidth || source.displayWidth || source.width, sh = source.videoHeight || source.displayHeight || source.height;
  if (!sw || !sh) return source;
  const s = Math.min(1, 1080 / Math.max(sw, sh)), w = Math.round(sw * s), h = Math.round(sh * s);
  let c = out.get(id);
  if (!c) out.set(id, c = { frame: document.createElement("canvas"), mask: document.createElement("canvas") });
  const { frame, mask } = c;
  if (frame.width !== w || frame.height !== h) {
    frame.width = w;
    frame.height = h;
  }
  const g = frame.getContext("2d");
  g.globalCompositeOperation = "source-over";
  g.clearRect(0, 0, w, h);
  g.drawImage(source, 0, 0, w, h);
  const result = segmenter.segment(frame), m = result.confidenceMasks[0];
  if (mask.width !== m.width || mask.height !== m.height) {
    mask.width = m.width;
    mask.height = m.height;
  }
  const mg = mask.getContext("2d"), img = mg.createImageData(m.width, m.height), a = m.getAsFloat32Array();
  for (let i = 0; i < a.length; i++) img.data[i * 4 + 3] = Math.max(0, Math.min(1, (a[i] - 0.3) / 0.4)) * 255;
  mg.putImageData(img, 0, 0);
  result.close();
  g.globalCompositeOperation = "destination-in";
  g.drawImage(mask, 0, 0, w, h);
  return frame;
}

// web/src/engine/animation.js
var ease = {
  linear: (t) => t,
  easeIn: (t) => t * t,
  easeOut: (t) => 1 - (1 - t) * (1 - t),
  easeInOut: (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  punch: (t) => 1 - Math.pow(1 - t, 4),
  // extra curves for the keyframe editor
  hold: () => 0,
  back: (t) => {
    const c = 1.70158;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  },
  bounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
  elastic: (t) => t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1
};
var EASES = Object.keys(ease);
var envelopes = {
  decay: (p) => 1 - p,
  attack: (p) => p,
  pulse: (p) => Math.sin(Math.PI * p),
  bell: (p) => Math.pow(Math.sin(Math.PI * p), 2),
  hold: (p) => Math.min(1, p * 8, (1 - p) * 8),
  flat: () => 1
};
var CURVES = Object.keys(envelopes);
var envelope = (name, p) => (envelopes[name] ?? envelopes.decay)(p);
var OVERLAY_Z = 100;
var DEFAULT_Z = { image: 0, line: 10, sticker: 20, shape: 30, text: OVERLAY_Z };
function zOf(layer, kind) {
  if (Number.isFinite(layer.z)) return layer.z;
  if (kind === "image" && layer.row < 0) return -layer.row;
  if (layer.behind) return kind === "shape" ? -20 : kind === "text" ? -10 : DEFAULT_Z[kind];
  return DEFAULT_Z[kind];
}
function sample(track, t, fallback) {
  if (typeof track === "number")
    return track;
  if (!track || track.length === 0)
    return fallback;
  if (t <= track[0].t)
    return track[0].v;
  const last = track[track.length - 1];
  if (t >= last.t)
    return last.v;
  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i], b = track[i + 1];
    if (t >= a.t && t <= b.t) {
      const p = (t - a.t) / (b.t - a.t || 1);
      return a.v + (b.v - a.v) * ease[b.ease ?? "linear"](p);
    }
  }
  return fallback;
}
function noise(seed, n) {
  const s = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}
var cameraLegacy = (tpl) => tpl.scene?.target === "layers";
function evaluate(tpl, time) {
  const images = tpl.imageLayers.filter((l) => !l.hidden && time >= l.start && time < l.end).map((layer) => {
    const lt = time - layer.start;
    return {
      layer,
      x: sample(layer.x, lt, 0),
      y: sample(layer.y, lt, 0),
      scale: sample(layer.scale, lt, 1),
      rotation: sample(layer.rotation, lt, 0),
      opacity: sample(layer.opacity, lt, 1),
      bx: sample(layer.bx, lt, 0),
      by: sample(layer.by, lt, 0),
      bw: sample(layer.bw, lt, 1),
      bh: sample(layer.bh, lt, 1),
      blur: sample(layer.blur, lt, 0),
      echo: sample(layer.echo, lt, 0)
    };
  });
  const texts = tpl.textLayers.filter((l) => !l.hidden && time >= l.start && time < l.end).map((layer) => {
    const progress = (time - layer.start) / (layer.end - layer.start);
    const f = Math.floor(time * tpl.fps);
    const lt = time - layer.start;
    return {
      layer,
      progress,
      dx: layer.shake ? noise(f, 1) * 8 : 0,
      dy: layer.shake ? noise(f, 2) * 8 : 0,
      // optional keyframe tracks (all default to "no change" so older templates render identically)
      tx: sample(layer.mx, lt, 0),
      ty: sample(layer.my, lt, 0),
      scale: sample(layer.scale, lt, 1),
      rot: sample(layer.rot, lt, 0),
      opacity: sample(layer.opacity, lt, 1)
    };
  });
  const lines = (tpl.lineLayers ?? []).filter((l) => !l.hidden && time >= l.start && time < l.end).map((layer) => {
    const lt = time - layer.start;
    return { layer, head: sample(layer.head, lt, 1), tail: sample(layer.tail, lt, 0), opacity: sample(layer.opacity, lt, 1) };
  });
  const stickers = (tpl.stickerLayers ?? []).filter((l) => !l.hidden && time >= l.start && time < l.end).map((layer) => {
    const lt = time - layer.start;
    return {
      layer,
      x: sample(layer.mx, lt, 0),
      y: sample(layer.my, lt, 0),
      scale: sample(layer.scale, lt, 1),
      rotation: sample(layer.rotation, lt, 0),
      opacity: sample(layer.opacity, lt, 1),
      arrow: sample(layer.arrow, lt, 1),
      heart: sample(layer.heart, lt, 1)
    };
  });
  const shapes = (tpl.shapeLayers ?? []).filter((l) => !l.hidden && time >= l.start && time < l.end).map((layer) => {
    const lt = time - layer.start;
    return {
      layer,
      x: sample(layer.mx, lt, 0),
      y: sample(layer.my, lt, 0),
      scale: sample(layer.scale, lt, 1),
      sx: sample(layer.sx, lt, 1),
      sy: sample(layer.sy, lt, 1),
      rot: sample(layer.rot, lt, 0),
      opacity: sample(layer.opacity, lt, 1)
    };
  });
  const effects = [];
  let camera = { dx: 0, dy: 0, rot: 0, sy: 1, sx: 1, zoom: 1 };
  for (const effect of tpl.effects) {
    if (effect.hidden)
      continue;
    const starts = effect.trigger === "beat" ? tpl.beats : [effect.start ?? 0];
    for (const s of starts) {
      const end = effect.hold && effect.trigger !== "beat" ? Math.min(tpl.duration, Math.max(s + effect.duration, ...tpl.imageLayers.filter((l) => !l.hidden && l.start <= s + 1e-6 && l.end > s).map((l) => l.end))) : s + effect.duration;
      if (time >= s && time < end) {
        const progress = Math.min(1, (time - s) / effect.duration);
        const intensity = (effect.intensity ?? 1) * envelope(effect.curve, progress);
        effects.push({ effect, progress, intensity });
        if (effect.type === "shake") {
          const f = Math.floor(time * tpl.fps);
          const amt = effect.amount ?? 30;
          camera = { ...camera, dx: camera.dx + noise(f, 3) * amt * intensity, dy: camera.dy + noise(f, 4) * amt * intensity, rot: camera.rot + noise(f, 5) * (effect.rotate ?? 0) * intensity, mv: camera.mv || effect.cover === true, cover: camera.cover || effect.cover === true && !!effect.rotate };
        }
        if (effect.type === "zoom")
          camera = { ...camera, zoom: camera.zoom * Math.max(0.05, 1 + (effect.amount ?? 0.15) * intensity) };
        if (effect.type === "whip")
          camera = { ...camera, rot: camera.rot + (effect.angle ?? 7) * intensity, dy: camera.dy + (effect.dy ?? 0) * intensity, cover: effect.cover !== false };
        if (effect.type === "spin") {
          const e = ease.easeInOut(progress);
          camera = { ...camera, rot: camera.rot + 360 * (effect.turns ?? 1) * (effect.direction === "ccw" ? -1 : 1) * e, cover: effect.cover !== false };
        }
        if (effect.type === "swing") camera = { ...camera, rot: camera.rot + (effect.angle ?? 6) * Math.sin(Math.PI * 2 * (effect.cycles ?? 2) * progress) * intensity, cover: effect.cover !== false };
        if (effect.type === "bounce") camera = { ...camera, dy: camera.dy - (effect.amount ?? 0.06) * tpl.height * Math.abs(Math.sin(Math.PI * (effect.cycles ?? 2) * progress)) * intensity, mv: camera.mv || effect.cover === true };
        if (effect.type === "heartbeat") {
          const b = progress < 0.2 ? Math.sin(Math.PI * progress / 0.2) : progress >= 0.3 && progress < 0.5 ? 0.7 * Math.sin(Math.PI * (progress - 0.3) / 0.2) : 0;
          camera = { ...camera, zoom: camera.zoom * (1 + (effect.amount ?? 0.12) * b * (effect.intensity ?? 1)) };
        }
        if (effect.type === "drift") camera = { ...camera, zoom: camera.zoom * (1 + (effect.amount ?? 0.12) * progress * (effect.intensity ?? 1)), dx: camera.dx + (effect.pan ?? 0) * tpl.width * (progress - 0.5) * (effect.intensity ?? 1) };
        if (effect.type === "flip") {
          const c = Math.cos(Math.PI * 2 * progress), v = Math.abs(c) < 0.012 ? 0.012 : c;
          camera = effect.direction === "v" ? { ...camera, sy: camera.sy * v } : { ...camera, sx: camera.sx * v };
        }
        if (effect.type === "collapse") {
          const k = Math.max(0.012, 1 - Math.pow(progress, 1.5));
          camera = effect.direction === "h" ? { ...camera, sx: k } : { ...camera, sy: k };
        }
      }
    }
  }
  if (camera.mv) camera = { ...camera, zoom: camera.zoom * (1 + 2 * Math.max(Math.abs(camera.dx) / tpl.width, Math.abs(camera.dy) / tpl.height)) };
  if (camera.cover && camera.rot) {
    const th = (Math.abs(camera.rot) % 180 + 180) % 180, a = (th > 90 ? 180 - th : th) * Math.PI / 180, r = Math.max(tpl.width / tpl.height, tpl.height / tpl.width);
    camera = { ...camera, zoom: camera.zoom * (Math.cos(a) + Math.sin(a) * r) };
  }
  const sc = tpl.scene ?? {}, legacy = cameraLegacy(tpl);
  const sr = sample(sc.r, time, 0);
  let sz = sample(sc.z, time, 1);
  if (sc.cover && sr) {
    const th = (Math.abs(sr) % 180 + 180) % 180, a = (th > 90 ? 180 - th : th) * Math.PI / 180, r = Math.max(tpl.width / tpl.height, tpl.height / tpl.width);
    sz *= Math.cos(a) + Math.sin(a) * r;
  }
  const scene = { z: sz, x: sample(sc.x, time, 0), y: sample(sc.y, time, 0), r: sr, all: !legacy };
  return { time, images, texts, lines, stickers, shapes, effects, camera, scene };
}

// web/src/engine/effects.js
var clamp01 = (v) => Math.max(0, Math.min(1, v));
var rnd = (a, b) => (noise(a, b) + 1) / 2;
var ID = (g) => {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
};
var pool = /* @__PURE__ */ new Map();
function make(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  if (typeof document !== "undefined") {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}
function scratch(slot, w, h) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  const key = `${slot}:${w}x${h}`;
  let s = pool.get(key);
  if (s === void 0) {
    const c = make(w, h);
    let g = null;
    try {
      g = c?.getContext?.("2d") ?? null;
    } catch {
      g = null;
    }
    s = g ? { c, g } : null;
    if (pool.size > 40) pool.clear();
    pool.set(key, s);
  }
  if (s) {
    ID(s.g);
    s.g.clearRect(0, 0, w, h);
  }
  return s;
}
function snap(ctx, W, H) {
  const s = scratch("snap", W, H);
  if (!s) return ctx.canvas;
  s.g.drawImage(ctx.canvas, 0, 0, W, H);
  return s.c;
}
var HAS_FILTER = typeof CanvasRenderingContext2D !== "undefined" && "filter" in CanvasRenderingContext2D.prototype;
function blurInto(g, src, px, W, H) {
  if (px < 0.4) {
    g.drawImage(src, 0, 0, W, H);
    return;
  }
  const m = px * 1.5;
  if (HAS_FILTER) {
    g.save();
    g.filter = `blur(${px}px)`;
    g.drawImage(src, -m, -m, W + 2 * m, H + 2 * m);
    g.restore();
    return;
  }
  const k = Math.max(2, Math.min(32, Math.round(px)));
  const a = scratch("blurA", W / k, H / k);
  if (!a) {
    g.drawImage(src, 0, 0, W, H);
    return;
  }
  const b = scratch("blurB", W / (k * 2), H / (k * 2));
  a.g.imageSmoothingEnabled = true;
  a.g.imageSmoothingQuality = "high";
  a.g.drawImage(src, 0, 0, a.c.width, a.c.height);
  let mid = a.c;
  if (b) {
    b.g.imageSmoothingEnabled = true;
    b.g.imageSmoothingQuality = "high";
    b.g.drawImage(a.c, 0, 0, b.c.width, b.c.height);
    mid = b.c;
  }
  g.save();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(mid, -k, -k, W + 2 * k, H + 2 * k);
  g.restore();
}
function channels(ctx, src, W, H, ox, oy) {
  const lc = scratch("chan", W, H);
  if (!lc) return false;
  const z = 1 + 2 * Math.max(Math.abs(ox) / W, Math.abs(oy) / H), dw = W * z, dh = H * z, x0 = (W - dw) / 2, y0 = (H - dh) / 2;
  ctx.save();
  ID(ctx);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  for (const [col, dx, dy] of [["#ff0000", -ox, -oy], ["#00ff00", 0, 0], ["#0000ff", ox, oy]]) {
    const g = lc.g;
    ID(g);
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    g.drawImage(src, x0 + dx, y0 + dy, dw, dh);
    g.globalCompositeOperation = "multiply";
    g.fillStyle = col;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "source-over";
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(lc.c, 0, 0);
  }
  ctx.restore();
  return true;
}
var star = (ctx, x, y, r) => {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
};
function drawPost(ctx, e, k, p, f, W, H) {
  const A = clamp01(k);
  switch (e.type) {
    // mirror: h = left half copied to the right, v = top to bottom, quad = both (kaleidoscope), x = right to left
    case "mirror": {
      if (A < 0.02) return true;
      const mode = e.mode ?? "h";
      let s = snap(ctx, W, H);
      ctx.save();
      ctx.globalAlpha = Math.min(1, A * 6);
      if (mode === "h" || mode === "quad") {
        ctx.save();
        ctx.translate(W, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(s, 0, 0, W / 2, H, 0, 0, W / 2, H);
        ctx.restore();
      }
      if (mode === "x") {
        ctx.save();
        ctx.translate(W, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(s, W / 2, 0, W / 2, H, W / 2, 0, W / 2, H);
        ctx.restore();
      }
      if (mode === "v" || mode === "quad") {
        if (mode === "quad") {
          ctx.globalAlpha = 1;
          s = snap(ctx, W, H);
          ctx.globalAlpha = Math.min(1, A * 6);
        }
        ctx.save();
        ctx.translate(0, H);
        ctx.scale(1, -1);
        ctx.drawImage(s, 0, 0, W, H / 2, 0, 0, W, H / 2);
        ctx.restore();
      }
      ctx.restore();
      return true;
    }
    // wave: rows slide left / right in a sine wave
    case "wave": {
      const s = snap(ctx, W, H), row = Math.max(2, Math.round(H / 200)), amp = (e.amount ?? 0.03) * W * A, len = (e.length ?? 0.18) * H, sp = (e.speed ?? 2) * Math.PI * 2;
      for (let y = 0; y < H; y += row) {
        const dx = Math.round(Math.sin(y / len * Math.PI * 2 + p * sp) * amp), h = Math.min(row, H - y);
        ctx.drawImage(s, 0, y, W, h, dx, y, W, h);
        ctx.drawImage(s, 0, y, W, h, dx + (dx > 0 ? -W : W), y, W, h);
      }
      return true;
    }
    // zoom blur: speed lines streaming out from a point
    case "zoomblur": {
      if (A < 0.02) return true;
      const s = snap(ctx, W, H), cx = (e.x ?? 0.5) * W, cy = (e.y ?? 0.5) * H, amt = (e.amount ?? 0.18) * A, N = 10;
      ctx.save();
      for (let i = 1; i <= N; i++) {
        const z = 1 + amt * (i / N);
        ctx.globalAlpha = 1 / (i + 1);
        ctx.setTransform(z, 0, 0, z, cx - cx * z, cy - cy * z);
        ctx.drawImage(s, 0, 0, W, H);
      }
      ctx.restore();
      return true;
    }
    // motion blur: smear along an angle
    case "motionblur": {
      if (A < 0.02) return true;
      const s = snap(ctx, W, H), a = (e.angle ?? 0) * Math.PI / 180, d = (e.amount ?? 0.05) * W * A, N = 10;
      ctx.save();
      for (let i = 1; i <= N; i++) {
        const o = (i / N - 0.5) * 2 * d;
        ctx.globalAlpha = 1 / (i + 1);
        ctx.drawImage(s, Math.cos(a) * o, Math.sin(a) * o, W, H);
      }
      ctx.restore();
      return true;
    }
    // chroma: clean RGB split on the whole frame
    case "chroma": {
      const s = snap(ctx, W, H), o = (e.amount ?? 0.012) * W * A, a = (e.angle ?? 0) * Math.PI / 180;
      channels(ctx, s, W, H, Math.cos(a) * o, Math.sin(a) * o);
      return true;
    }
    // VHS: colour bleed + rolling tracking band + scanlines + noise bar
    case "vhs": {
      let s = snap(ctx, W, H);
      const o = 5e-3 * W * Math.max(0.4, A);
      channels(ctx, s, W, H, o, 0);
      s = snap(ctx, W, H);
      const by = (p * 1.7 + rnd(f, 1) * 0.05) % 1 * H, bh = H * 0.07, dx = noise(f, 2) * W * 0.05 * Math.max(0.4, A);
      ctx.drawImage(s, 0, by, W, bh, dx, by, W, bh);
      ctx.save();
      ctx.globalAlpha = 0.22 * Math.max(0.4, A);
      ctx.fillStyle = "#000";
      const gap = Math.max(2, Math.round(H / 240)) * 2;
      for (let y = 0; y < H; y += gap) ctx.fillRect(0, y, W, gap / 2);
      ctx.globalAlpha = 0.5 * Math.max(0.4, A);
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, by + bh, W, Math.max(1, H / 400));
      ctx.restore();
      return true;
    }
    // filter: colour looks built from blend modes (works in every browser)
    case "filter": {
      const mode = e.mode ?? "grayscale";
      ctx.save();
      if (mode === "grayscale" || mode === "sepia") {
        ctx.globalAlpha = A;
        ctx.globalCompositeOperation = "saturation";
        ctx.fillStyle = "#808080";
        ctx.fillRect(0, 0, W, H);
        if (mode === "sepia") {
          ctx.globalCompositeOperation = "color";
          ctx.globalAlpha = A * 0.55;
          ctx.fillStyle = "#8a5a2b";
          ctx.fillRect(0, 0, W, H);
        }
      } else if (mode === "invert") {
        ctx.globalAlpha = A;
        ctx.globalCompositeOperation = "difference";
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, W, H);
      } else if (mode === "hue") {
        ctx.globalAlpha = A;
        ctx.globalCompositeOperation = "hue";
        ctx.fillStyle = `hsl(${Math.round(e.hue ?? p * 360)},100%,50%)`;
        ctx.fillRect(0, 0, W, H);
      } else if (mode === "vivid") {
        const s = snap(ctx, W, H);
        ctx.globalAlpha = A * 0.7;
        ctx.globalCompositeOperation = "overlay";
        ctx.drawImage(s, 0, 0, W, H);
        ctx.globalCompositeOperation = "saturation";
        ctx.globalAlpha = A * 0.5;
        ctx.fillStyle = "#ff2a2a";
        ctx.fillRect(0, 0, W, H);
      } else if (mode === "dark") {
        ctx.globalAlpha = A * 0.8;
        ctx.globalCompositeOperation = "multiply";
        ctx.fillStyle = e.color ?? "#000";
        ctx.fillRect(0, 0, W, H);
      } else if (mode === "duotone") {
        ctx.globalAlpha = A;
        ctx.globalCompositeOperation = "saturation";
        ctx.fillStyle = "#808080";
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = "lighten";
        ctx.fillStyle = (e.colors ?? ["#1b0b4d", "#ff4fa3"])[0];
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = "multiply";
        ctx.fillStyle = (e.colors ?? ["#1b0b4d", "#ff4fa3"])[1];
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
      return true;
    }
    // glow: soft bloom (dreamy)
    case "glow": {
      const s = snap(ctx, W, H), b = scratch("glow", W, H);
      if (!b) return true;
      blurInto(b.g, s, (e.amount ?? 0.03) * W, W, H);
      ctx.save();
      ctx.globalCompositeOperation = e.blend ?? "screen";
      ctx.globalAlpha = clamp01(A * (e.alpha ?? 0.7));
      ctx.drawImage(b.c, 0, 0);
      ctx.restore();
      return true;
    }
    // light leak: warm blobs of colour drifting across
    case "leak": {
      const cols = e.colors ?? ["#ff9a3c", "#ff2d6f"];
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      cols.forEach((c, i) => {
        const cx = W * (i ? 1.05 - p * 0.9 : -0.05 + p * 0.9), cy = H * (0.25 + 0.5 * i + 0.1 * Math.sin(p * 5 + i)), r = H * (e.radius ?? 0.7);
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, c);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = clamp01(A * (e.alpha ?? 0.85) * (0.85 + 0.15 * noise(f, 40 + i)));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      });
      ctx.restore();
      return true;
    }
    // strobe: hard on / off flashes (rate = frames per flash)
    case "strobe": {
      const on = Math.floor(f / Math.max(1, Math.round(e.rate ?? 3))) % 2 === 0;
      if (on) {
        ctx.save();
        ctx.globalCompositeOperation = e.blend ?? "source-over";
        ctx.globalAlpha = clamp01(A * (e.alpha ?? 0.85));
        ctx.fillStyle = e.color ?? "#fff";
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      return true;
    }
    // flicker: random brightness drops like an old projector / bad bulb
    case "flicker": {
      ctx.save();
      ctx.globalAlpha = clamp01(A * (e.alpha ?? 0.75) * rnd(f, 7) * (rnd(f, 8) > 0.45 ? 1 : 0.15));
      ctx.fillStyle = e.color ?? "#000";
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      return true;
    }
    // horizontal slices: rows of the frame slide sideways
    case "hslice": {
      const s = snap(ctx, W, H), n = Math.max(2, Math.min(40, Math.round(e.count ?? 8))), sh = H / n;
      for (let i = 0; i < n; i++) {
        const dx = Math.round((i % 2 ? 1 : -1) * W * (e.amount ?? 0.2) * A), y = Math.floor(i * sh), h = Math.ceil(sh);
        if (!dx) continue;
        ctx.drawImage(s, 0, y, W, h, dx, y, W, h);
        ctx.drawImage(s, 0, y, W, h, dx + (dx > 0 ? -W : W), y, W, h);
      }
      return true;
    }
    // iris: a circle closes (mode 'out') or opens (mode 'in') on the picture
    case "iris": {
      const R = Math.hypot(W, H) / 2, t = e.mode === "in" ? p : 1 - p, r = Math.max(0, R * (1 - Math.pow(1 - t, 2)));
      ctx.save();
      ctx.fillStyle = e.color ?? "#000";
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      ctx.arc((e.x ?? 0.5) * W, (e.y ?? 0.5) * H, r, 0, Math.PI * 2, true);
      ctx.fill("evenodd");
      ctx.restore();
      return true;
    }
    // curtain: two bars close from the sides, then open
    case "curtain": {
      const w = W / 2 * clamp01(A) * (e.cover ?? 0.8);
      ctx.save();
      ctx.fillStyle = e.color ?? "#000";
      ctx.fillRect(0, 0, w, H);
      ctx.fillRect(W - w, 0, w, H);
      ctx.restore();
      return true;
    }
    // sparkle: twinkling four-point stars
    case "sparkle": {
      const n = Math.max(1, Math.min(120, Math.round(e.count ?? 28))), seed = e.seed ?? 1;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = e.color ?? "#fff6c8";
      for (let i = 0; i < n; i++) {
        const ph = (p * (e.speed ?? 2) + rnd(i + seed, 3)) % 1, a = Math.sin(Math.PI * ph);
        if (a < 0.05) continue;
        ctx.globalAlpha = clamp01(a * (e.alpha ?? 1));
        star(ctx, rnd(i + seed, 1) * W, rnd(i + seed, 2) * H, W * (e.size ?? 0.03) * (0.4 + rnd(i + seed, 4)) * a);
      }
      ctx.restore();
      return true;
    }
    // confetti: coloured paper falling
    case "confetti": {
      const n = Math.max(1, Math.min(200, Math.round(e.count ?? 70))), cols = e.colors ?? ["#ff3d71", "#ffd23f", "#3ddc97", "#4cc9f0", "#b388ff", "#ffffff"];
      ctx.save();
      for (let i = 0; i < n; i++) {
        const sp = 0.9 + rnd(i, 3) * 0.9, y = -H * 0.1 + (p * sp + rnd(i, 2) * 0.35) * H * 1.15 - rnd(i, 5) * H * 0.35, x = rnd(i, 1) * W + Math.sin(p * 6 + i) * W * 0.03;
        if (y < -40 || y > H + 40) continue;
        ctx.globalAlpha = clamp01((1 - p) * 4);
        ctx.fillStyle = cols[i % cols.length];
        ctx.translate(x, y);
        ctx.rotate(p * (4 + rnd(i, 6) * 8) + i);
        ctx.fillRect(-W * 0.012, -W * 6e-3, W * 0.024, W * 0.012 * (0.4 + Math.abs(Math.sin(p * 9 + i))));
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      ctx.restore();
      return true;
    }
    // old film: heavy grain, flicker, dust and a vertical scratch
    case "filmgrain": {
      ctx.save();
      ctx.globalAlpha = clamp01(A * 0.08 * rnd(f, 9));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, W, H);
      const sz = Math.max(1, W / 360);
      for (let i = 0; i < 700; i++) {
        ctx.globalAlpha = clamp01(A * (0.05 + rnd(f, i + 300) * 0.12));
        ctx.fillStyle = rnd(f, i + 900) > 0.5 ? "#fff" : "#000";
        ctx.fillRect(rnd(f, i + 1e3) * W, rnd(f, i + 2e3) * H, sz, sz);
      }
      if (rnd(f, 11) > 0.55) {
        ctx.globalAlpha = A * 0.25;
        ctx.fillStyle = "#fff";
        ctx.fillRect(rnd(f, 12) * W, 0, Math.max(1, W / 700), H);
      }
      ctx.restore();
      return true;
    }
    // vignette: dark soft edges
    case "vignette": {
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * (e.inner ?? 0.25), W / 2, H / 2, Math.hypot(W, H) * 0.5);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, e.color ?? "#000");
      ctx.save();
      ctx.globalAlpha = clamp01(A * (e.alpha ?? 0.9));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      return true;
    }
    default:
      return false;
  }
}
var FILTER_NATIVE = HAS_FILTER;
var MUL = (a, b) => {
  const o = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = b[r * 4] * a[c] + b[r * 4 + 1] * a[4 + c] + b[r * 4 + 2] * a[8 + c] + (c === 3 ? b[r * 4 + 3] : 0);
  return o;
};
var num = (v, d) => {
  const x = parseFloat(v);
  if (!Number.isFinite(x)) return d;
  return /%/.test(v) ? x / 100 : x;
};
function parseFilter(str) {
  let m = null, blur = 0;
  for (const [, name, arg] of String(str).matchAll(/([a-z-]+)\(([^)]*)\)/gi)) {
    let t = null;
    const v = arg.trim();
    if (name === "blur") {
      blur += parseFloat(v) || 0;
      continue;
    }
    if (name === "grayscale") {
      const i = 1 - Math.min(1, num(v, 1));
      t = [0.2126 + 0.7874 * i, 0.7152 - 0.7152 * i, 0.0722 - 0.0722 * i, 0, 0.2126 - 0.2126 * i, 0.7152 + 0.2848 * i, 0.0722 - 0.0722 * i, 0, 0.2126 - 0.2126 * i, 0.7152 - 0.7152 * i, 0.0722 + 0.9278 * i, 0];
    } else if (name === "sepia") {
      const i = 1 - Math.min(1, num(v, 1));
      t = [0.393 + 0.607 * i, 0.769 - 0.769 * i, 0.189 - 0.189 * i, 0, 0.349 - 0.349 * i, 0.686 + 0.314 * i, 0.168 - 0.168 * i, 0, 0.272 - 0.272 * i, 0.534 - 0.534 * i, 0.131 + 0.869 * i, 0];
    } else if (name === "saturate") {
      const s = num(v, 1);
      t = [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0];
    } else if (name === "hue-rotate") {
      const a = (parseFloat(v) || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      t = [0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0, 0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283, 0, 0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0];
    } else if (name === "brightness") {
      const b = num(v, 1);
      t = [b, 0, 0, 0, 0, b, 0, 0, 0, 0, b, 0];
    } else if (name === "contrast") {
      const c = num(v, 1), o = 0.5 - 0.5 * c;
      t = [c, 0, 0, o, 0, c, 0, o, 0, 0, c, o];
    } else if (name === "invert") {
      const a = Math.min(1, num(v, 1)), k = 1 - 2 * a;
      t = [k, 0, 0, a, 0, k, 0, a, 0, 0, k, a];
    }
    if (t) m = m ? MUL(m, t) : t;
  }
  return { m, blur };
}
function applyColorMatrix(g, W, H, m) {
  let img;
  try {
    img = g.getImageData(0, 0, W, H);
  } catch {
    return;
  }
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

// web/src/engine/renderer.js
var dims = (s) => ({ w: s.videoWidth || s.width, h: s.videoHeight || s.height });
var FALLBACK_FONT = "Impact, Arial Black, sans-serif";
function fillFor(ctx, fill, size) {
  if (!Array.isArray(fill)) return fill;
  const g = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
  g.addColorStop(0, fill[0]);
  g.addColorStop(1, fill[1]);
  return g;
}
var stickerImgs = /* @__PURE__ */ new Map();
function stickerImg(src) {
  let e = stickerImgs.get(src);
  if (!e) {
    const im = new Image();
    e = { im, ready: new Promise((r) => {
      im.onload = im.onerror = r;
    }) };
    im.src = src;
    stickerImgs.set(src, e);
  }
  return e.im.complete && e.im.naturalWidth ? e.im : null;
}
function drawHeart(ctx, size, arrow, heart) {
  const s = size / 100;
  ctx.save();
  ctx.scale(s, s);
  if (arrow > 1e-3) {
    ctx.save();
    ctx.translate(-575 * (1 - arrow), 0);
    ctx.rotate(-0.28);
    ctx.strokeStyle = "#e0a526";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-120, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
    ctx.fillStyle = "#f6f0e0";
    for (const o of [0, 16]) {
      ctx.beginPath();
      ctx.moveTo(-120 + o, 0);
      ctx.lineTo(-142 + o, -14);
      ctx.lineTo(-116 + o, -3);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-120 + o, 0);
      ctx.lineTo(-142 + o, 14);
      ctx.lineTo(-116 + o, 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  if (heart < 0.01) {
    ctx.restore();
    return;
  }
  ctx.scale(heart, heart);
  ctx.beginPath();
  ctx.moveTo(0, 38);
  ctx.bezierCurveTo(-110, -30, -60, -92, 0, -42);
  ctx.bezierCurveTo(60, -92, 110, -30, 0, 38);
  ctx.closePath();
  const g = ctx.createLinearGradient(-60, -80, 50, 50);
  g.addColorStop(0, "#ff7aa8");
  g.addColorStop(1, "#d81b60");
  ctx.shadowColor = "rgba(120,0,50,0.45)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.beginPath();
  ctx.ellipse(-34, -38, 16, 9, -0.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
function drawBackground(ctx, b, W, H) {
  if (b.type === "solid") ctx.fillStyle = b.color ?? "#000000";
  else if (b.type === "linear") {
    const a = (b.angle ?? 180) * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), len = Math.abs(W * dx) + Math.abs(H * dy);
    const g = ctx.createLinearGradient(W / 2 - dx * len / 2, H / 2 - dy * len / 2, W / 2 + dx * len / 2, H / 2 + dy * len / 2);
    g.addColorStop(0, b.from ?? "#000000");
    if (b.mid) g.addColorStop(0.5, b.mid);
    g.addColorStop(1, b.to ?? "#000000");
    ctx.fillStyle = g;
  } else {
    const g = ctx.createRadialGradient(W * (b.cx ?? 0.5), H * (b.cy ?? 0.4), 0, W * (b.cx ?? 0.5), H * (b.cy ?? 0.4), H * (b.radius ?? 0.8));
    g.addColorStop(0, b.inner);
    g.addColorStop(1, b.outer);
    ctx.fillStyle = g;
  }
  ctx.fillRect(0, 0, W, H);
}
function shapePath(ctx, type, ox, oy, w, h, r) {
  const cx = ox + w / 2, cy = oy + h / 2;
  ctx.beginPath();
  if (type === "circle") ctx.ellipse(cx, cy, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
  else if (type === "triangle") {
    ctx.moveTo(cx, oy);
    ctx.lineTo(ox + w, oy + h);
    ctx.lineTo(ox, oy + h);
    ctx.closePath();
  } else if (type === "diamond") {
    ctx.moveTo(cx, oy);
    ctx.lineTo(ox + w, cy);
    ctx.lineTo(cx, oy + h);
    ctx.lineTo(ox, cy);
    ctx.closePath();
  } else if (type === "star") {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? 0.45 : 1, x = cx + Math.cos(a) * k * (w / 2), y = cy + Math.sin(a) * k * (h / 2);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
  } else {
    const rr = Math.max(0, Math.min(r ?? 0, Math.abs(w) / 2, Math.abs(h) / 2));
    if (rr < 0.5) ctx.rect(ox, oy, w, h);
    else {
      ctx.moveTo(ox + rr, oy);
      ctx.arcTo(ox + w, oy, ox + w, oy + h, rr);
      ctx.arcTo(ox + w, oy + h, ox, oy + h, rr);
      ctx.arcTo(ox, oy + h, ox, oy, rr);
      ctx.arcTo(ox, oy, ox + w, oy, rr);
      ctx.closePath();
    }
  }
}
function drawShapes(ctx, shapes, W, H) {
  for (const s of shapes) {
    const L = s.layer, w = L.w ?? 100, h = L.h ?? 100, sx = s.scale * s.sx, sy = s.scale * s.sy;
    if (Math.abs(sx) < 2e-3 || Math.abs(sy) < 2e-3) continue;
    const ox = L.anchor === "left" ? 0 : L.anchor === "right" ? -w : -w / 2, oy = L.anchor === "top" ? 0 : L.anchor === "bottom" ? -h : -h / 2;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, s.opacity));
    ctx.translate((L.x ?? W / 2) + s.x, (L.y ?? H / 2) + s.y);
    ctx.rotate(((L.rotation ?? 0) + s.rot) * Math.PI / 180);
    ctx.scale(sx, sy);
    ctx.lineJoin = "round";
    shapePath(ctx, L.shape ?? "rect", ox, oy, w, h, L.radius);
    if (L.shadow) {
      ctx.shadowColor = L.shadow.color;
      ctx.shadowBlur = L.shadow.blur ?? 0;
      ctx.shadowOffsetX = L.shadow.dx ?? 0;
      ctx.shadowOffsetY = L.shadow.dy ?? 0;
    }
    if (L.fill) {
      if (Array.isArray(L.fill)) {
        const g = L.fillDir === "right" ? ctx.createLinearGradient(ox, 0, ox + w, 0) : ctx.createLinearGradient(0, oy, 0, oy + h);
        g.addColorStop(0, L.fill[0]);
        g.addColorStop(1, L.fill[1]);
        ctx.fillStyle = g;
      } else ctx.fillStyle = L.fill;
      ctx.fill();
    }
    if ((L.strokeW ?? 0) > 0) {
      ctx.shadowColor = "transparent";
      ctx.lineWidth = L.strokeW;
      ctx.strokeStyle = L.stroke ?? "#ffffff";
      ctx.stroke();
    }
    ctx.restore();
  }
}
function applyScene(ctx, sc, W, H) {
  const py = sc.all ? H / 2 : H;
  ctx.translate(W / 2 + sc.x, py + sc.y);
  if (sc.r) ctx.rotate(sc.r * Math.PI / 180);
  if (sc.z !== 1) ctx.scale(sc.z, sc.z);
  ctx.translate(-W / 2, -py);
}
function renderFrame(ctx, tpl, images, time) {
  const { width: W, height: H } = tpl;
  const st = evaluate(tpl, time);
  ctx.save();
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2 + st.camera.dx, H / 2 + st.camera.dy);
  if (st.camera.rot) ctx.rotate(st.camera.rot * Math.PI / 180);
  if (st.camera.zoom !== 1 || st.camera.sx !== 1 || st.camera.sy !== 1) ctx.scale(st.camera.zoom * st.camera.sx, st.camera.zoom * st.camera.sy);
  ctx.translate(-W / 2, -H / 2);
  if (tpl.background) drawBackground(ctx, tpl.background, W, H);
  if (st.scene.all) applyScene(ctx, st.scene, W, H);
  for (const { effect, progress } of st.effects) {
    if (effect.type !== "textwall") continue;
    const size = effect.size ?? 560, a = Math.sin(Math.PI * progress) * (effect.alpha ?? 0.95);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate((effect.angle ?? -10) * Math.PI / 180);
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    ctx.font = `${effect.weight ?? 900} ${size}px ${effect.font ?? FALLBACK_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = effect.color ?? "#fff";
    if (effect.blur) ctx.filter = `blur(${effect.blur}px)`;
    const tw = ctx.measureText(effect.text).width + size * 0.15;
    const off = (progress - 0.5) * W * (effect.travel ?? 0.9);
    for (let r = -2; r <= 2; r++)
      for (let c = -2; c <= 2; c++)
        ctx.fillText(effect.text, off * (r % 2 ? -1 : 1) + c * tw, r * size * 0.78);
    ctx.restore();
  }
  const rgb = st.effects.find((e) => e.effect.type === "rgb-split");
  const grade = tpl.grade ?? "";
  const drawPhoto = (im) => {
    let src = im.layer.vid ? im.layer.cutVideo ? cutFrame(images.video?.(im.layer, time), im.layer.id) : images.video?.(im.layer, time) : images[im.layer.slot] ?? (im.layer.fallback != null ? images[im.layer.fallback] : null);
    if (!src) return;
    const raw = src, lid = im.layer.id ?? `slot${im.layer.slot}`;
    if (im.layer.chroma) src = chromaKey(src, im.layer.chroma, im.layer.id ?? `slot${im.layer.slot}`, !!im.layer.vid);
    if (im.layer.erase) src = eraseStrokes(src, raw, im.layer.erase, lid, !!im.layer.vid, JSON.stringify(im.layer.chroma ?? null));
    const clipMask = im.layer.mask?.feather > 0 ? null : im.layer.mask;
    const { w: fw, h: fh } = dims(src), cr = im.layer.crop, sx = cr ? fw * (cr.l ?? 0) : 0, sy = cr ? fh * (cr.t ?? 0) : 0;
    const w = cr ? Math.max(1, fw * (1 - (cr.l ?? 0) - (cr.r ?? 0))) : fw, h = cr ? Math.max(1, fh * (1 - (cr.t ?? 0) - (cr.b ?? 0))) : fh;
    const odd = Math.abs((im.layer.turn ?? 0) / 90) % 2 === 1, vw = odd ? h : w, vh = odd ? w : h;
    const blit = (g, x, y, dw, dh) => cr ? g.drawImage(src, sx, sy, w, h, x, y, dw, dh) : g.drawImage(src, x, y, dw, dh);
    const bx = im.bx * W, by = im.by * H, bw = im.bw * W, bh = im.bh * H;
    if (bw < 1 || bh < 1) return;
    let pad = 1;
    const place = (g, ox, oy, k) => {
      const fit = im.layer.fit === "contain" ? Math.min : Math.max;
      const fill = (im.layer.fit === "height" ? bh / vh : fit(bw / vw, bh / vh)) * im.scale * k * pad;
      const cy = im.layer.anchor === "bottom" ? by + bh - vh * fill / 2 : by + bh / 2;
      g.translate(bx + bw / 2 + im.x + ox, cy + im.y + oy);
      g.rotate(im.rotation * Math.PI / 180);
      if (im.layer.flipX || im.layer.flipY) g.scale(im.layer.flipX ? -1 : 1, im.layer.flipY ? -1 : 1);
      if (im.layer.turn) g.rotate(im.layer.turn * Math.PI / 180);
      return fill;
    };
    const over = (g, ox = 0, oy = 0, k = 1, alpha = im.opacity, tint = null) => {
      const wash = im.layer.wash && k === 1 && !im.layer.noclip ? [].concat(im.layer.wash) : [];
      if (!wash.length && !tint) return;
      g.save();
      if (!im.layer.noclip) {
        g.beginPath();
        g.rect(bx, by, bw, bh);
        g.clip();
      }
      maskClip(g, clipMask, bx, by, bw, bh);
      const fill = place(g, ox, oy, k), rw = w * fill, rh = h * fill;
      g.filter = "none";
      g.shadowColor = "transparent";
      if (tint) {
        g.globalCompositeOperation = "multiply";
        g.fillStyle = tint;
        g.fillRect(-rw / 2, -rh / 2, rw, rh);
      }
      for (const x of wash) {
        g.globalCompositeOperation = x.m ?? "soft-light";
        g.globalAlpha = Math.max(0, Math.min(1, alpha * (x.a ?? 0.3)));
        g.fillStyle = x.c ?? "#000000";
        g.fillRect(-rw / 2, -rh / 2, rw, rh);
      }
      g.restore();
    };
    const draw = (ox, k, alpha, blur, comp, tint, oy = 0, g = ctx, emu = false) => {
      const fstr = `${grade} ${im.layer.filter ?? ""} ${blur > 0.5 ? `blur(${blur}px)` : ""}`.trim();
      if (!FILTER_NATIVE && !emu && fstr) {
        const lc = scratch("emu", W, H), pf = parseFilter(fstr);
        if (lc && (pf.m || pf.blur > 0.4)) {
          lc.g.setTransform(g.getTransform());
          draw(ox, k, alpha, 0, comp, tint, oy, lc.g, true);
          lc.g.setTransform(1, 0, 0, 1, 0, 0);
          if (pf.m) applyColorMatrix(lc.g, W, H, pf.m);
          let out2 = lc.c;
          if (pf.blur > 0.4) {
            const b2 = scratch("emu2", W, H);
            if (b2) {
              blurInto(b2.g, lc.c, pf.blur, W, H);
              out2 = b2.c;
            }
          }
          g.save();
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.globalCompositeOperation = comp || im.layer.blend || "source-over";
          g.drawImage(out2, 0, 0);
          g.restore();
          over(g);
          return;
        }
      }
      g.save();
      if (!im.layer.noclip) {
        g.beginPath();
        g.rect(bx, by, bw, bh);
        g.clip();
      }
      maskClip(g, clipMask, bx, by, bw, bh);
      g.globalAlpha = alpha;
      if (comp || im.layer.blend) g.globalCompositeOperation = comp || im.layer.blend;
      const back = im.layer.back;
      if (back && k === 1 && !comp) {
        if (back.type === "blur") {
          const cf = Math.max(bw / w, bh / h) * 1.2;
          g.save();
          if (FILTER_NATIVE) g.filter = `blur(${back.amount ?? 40}px) brightness(${back.dim ?? 0.8})`;
          blit(g, bx + bw / 2 - w * cf / 2, by + bh / 2 - h * cf / 2, w * cf, h * cf);
          if (!FILTER_NATIVE) {
            g.globalAlpha = 1 - (back.dim ?? 0.8);
            g.fillStyle = "#000";
            g.fillRect(bx, by, bw, bh);
          }
          g.restore();
        } else if (back.type === "color") {
          g.fillStyle = back.color ?? "#000000";
          g.fillRect(bx, by, bw, bh);
        } else if (back.type === "gradient") {
          const gr = g.createLinearGradient(0, by, 0, by + bh);
          gr.addColorStop(0, back.from ?? "#000000");
          gr.addColorStop(1, back.to ?? "#000000");
          g.fillStyle = gr;
          g.fillRect(bx, by, bw, bh);
        }
      }
      if (fstr && FILTER_NATIVE) g.filter = fstr;
      if (im.layer.glow) {
        g.shadowColor = im.layer.glowColor ?? "#ffffff";
        g.shadowBlur = im.layer.glow;
      }
      const fill = place(g, ox, oy, k);
      blit(g, -w * fill / 2, -h * fill / 2, w * fill, h * fill);
      g.restore();
      if (!emu) over(g, ox, oy, k, alpha, tint);
    };
    ctx.save();
    if (im.layer.scene && !st.scene.all) applyScene(ctx, st.scene, W, H);
    if (im.echo > 0.01) draw(0, 1.35, im.echo * im.opacity, 10);
    if (rgb) {
      const o = (rgb.effect.amount ?? 18) * rgb.intensity, ang = (rgb.effect.angle ?? 0) * Math.PI / 180, ox = Math.cos(ang) * o, oy = Math.sin(ang) * o, lc = scratch("rgbpass", W, H);
      if (lc) {
        pad = 1 + 2 * Math.max(Math.abs(ox) / W, Math.abs(oy) / H);
        const cam = ctx.getTransform ? ctx.getTransform() : null;
        for (const [col, dx, dy] of [["#ff0000", -ox, -oy], ["#00ff00", 0, 0], ["#0000ff", ox, oy]]) {
          const g = lc.g;
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.globalCompositeOperation = "source-over";
          g.globalAlpha = 1;
          g.fillStyle = "#000";
          g.fillRect(0, 0, W, H);
          if (cam) g.setTransform(cam);
          draw(dx, 1, im.opacity, im.blur, null, null, dy, g);
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.globalCompositeOperation = "multiply";
          g.fillStyle = col;
          g.fillRect(0, 0, W, H);
          g.globalCompositeOperation = "source-over";
          ctx.save();
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalCompositeOperation = "lighter";
          ctx.drawImage(lc.c, 0, 0);
          ctx.restore();
        }
        pad = 1;
      } else draw(0, 1, im.opacity, im.blur);
    } else draw(0, 1, im.opacity, im.blur);
    ctx.restore();
  };
  const drawLine = ({ layer, head, tail, opacity }) => {
    const pts = (layer.path ?? []).map(([x, y]) => [x * W, y * H]);
    const a = Math.min(head, tail), b = Math.max(head, tail);
    if (b - a < 2e-3 || pts.length < 2) return;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = layer.color ?? "#fff";
    ctx.lineWidth = layer.width ?? 3;
    ctx.lineCap = "round";
    ctx.shadowColor = layer.color ?? "#fff";
    ctx.shadowBlur = 6;
    ctx.beginPath();
    const n = 48 * Math.max(1, pts.length - 2);
    for (let i = 0; i <= n; i++) {
      const [x, y] = pathPoint(pts, a + (b - a) * i / n);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  };
  const drawSticker = (s) => {
    if (!["heart", "image", "emoji"].includes(s.layer.kind)) return;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, s.opacity));
    ctx.translate(s.layer.x + s.x, s.layer.y + s.y);
    ctx.rotate(((s.layer.angle ?? 0) + s.rotation) * Math.PI / 180);
    ctx.scale(s.scale, s.scale);
    if (s.layer.kind === "image") {
      const im = stickerImg(s.layer.src), w = s.layer.size ?? 300, h = w * (s.layer.aspect ?? (im ? im.naturalHeight / im.naturalWidth : 1));
      if (im) ctx.drawImage(im, -w / 2, -h / 2, w, h);
    } else if (s.layer.kind === "emoji") {
      ctx.font = `${s.layer.size ?? 200}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(s.layer.emoji ?? "", 0, 0);
    } else drawHeart(ctx, s.layer.size ?? 150, s.arrow, s.heart);
    ctx.restore();
  };
  const items = [];
  const add = (kind, rank, list, run) => list.forEach((x, i) => items.push({ z: zOf(x.layer, kind), rank, i, run: () => run(x) }));
  const drawImageLayer = (im) => {
    const m = im.layer.mask;
    if (!(m?.feather > 0)) return drawPhoto(im);
    const a = scratch("feather-a", W, H), shape = scratch("feather-m", W, H), soft = scratch("feather-s", W, H);
    if (!a || !shape || !soft) return drawPhoto(im);
    const main = ctx, cam = main.getTransform();
    for (const x of [a, shape, soft]) {
      x.g.setTransform(1, 0, 0, 1, 0, 0);
      x.g.globalCompositeOperation = "source-over";
      x.g.clearRect(0, 0, W, H);
    }
    a.g.setTransform(cam);
    ctx = a.g;
    drawPhoto(im);
    ctx = main;
    const bx = im.bx * W, by = im.by * H, bw = im.bw * W, bh = im.bh * H;
    shape.g.save();
    shape.g.setTransform(cam);
    maskClip(shape.g, m, bx, by, bw, bh);
    shape.g.fillStyle = "#fff";
    shape.g.fillRect(bx, by, bw, bh);
    shape.g.restore();
    blurInto(soft.g, shape.c, m.feather * Math.min(bw, bh) * 0.15, W, H);
    a.g.setTransform(1, 0, 0, 1, 0, 0);
    a.g.globalCompositeOperation = "destination-in";
    a.g.drawImage(soft.c, 0, 0);
    main.save();
    main.setTransform(1, 0, 0, 1, 0, 0);
    main.globalCompositeOperation = im.layer.blend ?? "source-over";
    main.drawImage(a.c, 0, 0);
    main.restore();
  };
  add("image", 0, st.images, drawImageLayer);
  add("line", 1, st.lines, drawLine);
  add("sticker", 2, st.stickers, drawSticker);
  add("shape", 3, st.shapes, (s) => drawShapes(ctx, [s], W, H));
  add("text", 4, st.texts, (t) => drawTexts(ctx, [t], W));
  items.sort((p, q) => p.z - q.z || p.rank - q.rank || p.i - q.i);
  for (const it of items) if (it.z < OVERLAY_Z) it.run();
  ctx.restore();
  const f = Math.floor(time * tpl.fps);
  for (const { effect, intensity, progress } of st.effects) {
    if (effect.type === "fade") {
      ctx.fillStyle = effect.color ?? "#000";
      ctx.globalAlpha = Math.max(0, Math.min(1, effect.mode === "in" ? 1 - progress : progress));
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
      continue;
    }
    if (effect.type === "flash") {
      ctx.save();
      if (effect.blend) ctx.globalCompositeOperation = effect.blend;
      ctx.fillStyle = effect.color ?? "#fff";
      ctx.globalAlpha = Math.max(0, Math.min(1, intensity));
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    } else if (effect.type === "vslice") {
      const n = Math.max(2, Math.min(40, Math.round(effect.count ?? 6))), sw = W / n, vs = snap(ctx, W, H);
      for (let i = 0; i < n; i++) {
        const dy = Math.round((i % 2 ? 1 : -1) * H * (effect.amount ?? 0.25) * intensity), x = Math.floor(i * sw), w = Math.ceil(sw);
        if (!dy) continue;
        ctx.drawImage(vs, x, 0, w, H, x, dy, w, H);
        if (effect.color) {
          ctx.fillStyle = effect.color;
          ctx.fillRect(x, dy > 0 ? 0 : H + dy, w, Math.abs(dy));
        } else ctx.drawImage(vs, x, 0, w, H, x, dy + (dy > 0 ? -H : H), w, H);
      }
    } else if (effect.type === "spotlight") {
      const cx = (effect.x ?? 0.5) * W, cy = (effect.y ?? 0.45) * H, r = (effect.radius ?? 0.35) * Math.min(W, H), soft = effect.softness ?? 1.5;
      const g = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * Math.max(0.7, soft));
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, effect.color ?? "#000");
      ctx.fillStyle = g;
      ctx.globalAlpha = Math.max(0, Math.min(1, (effect.intensity ?? 0.8) * Math.min(1, progress * 6, (1 - progress) * 6)));
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    } else if (effect.type === "glitch") {
      const n = Math.max(1, Math.min(40, Math.round(effect.slices ?? 6))), gs = snap(ctx, W, H);
      for (let i = 0; i < n; i++) {
        const y = Math.floor((noise(f, i) + 1) / 2 * H), sh = 20 + Math.floor((noise(f, i + 9) + 1) / 2 * (effect.maxHeight ?? 80));
        const dx = noise(f, i + 20) * (effect.shift ?? 60) * intensity;
        ctx.drawImage(gs, 0, y, W, sh, dx, y, W, sh);
        ctx.drawImage(gs, 0, y, W, sh, dx + (dx > 0 ? -W : W), y, W, sh);
      }
    } else if (effect.type === "blur") {
      const px = (effect.amount ?? 14) * intensity;
      if (px > 0.3) blurInto(ctx, snap(ctx, W, H), px, W, H);
    } else if (effect.type === "pixelate") {
      const b = Math.max(1, Math.round((effect.size ?? 28) * intensity));
      if (b > 1) {
        const sw = Math.max(1, Math.ceil(W / b)), sh = Math.max(1, Math.ceil(H / b)), t = scratch("pix", sw, sh);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (t) {
          t.g.drawImage(ctx.canvas, 0, 0, W, H, 0, 0, sw, sh);
          ctx.drawImage(t.c, 0, 0, sw, sh, 0, 0, W, H);
        }
        ctx.restore();
      }
    } else if (effect.type === "scanlines") {
      const gap = Math.max(2, Math.round(effect.gap ?? 4));
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, intensity * (effect.alpha ?? 0.35)));
      ctx.fillStyle = effect.color ?? "#000";
      for (let y = 0; y < H; y += gap) ctx.fillRect(0, y, W, Math.max(1, gap / 2));
      ctx.restore();
    } else if (effect.type === "letterbox") {
      const bar = H * (effect.bar ?? 0.12) * Math.min(1, intensity);
      ctx.fillStyle = effect.color ?? "#000";
      ctx.fillRect(0, 0, W, bar);
      ctx.fillRect(0, H - bar, W, bar);
    } else if (effect.type === "tint") {
      ctx.save();
      ctx.globalCompositeOperation = effect.blend ?? "overlay";
      ctx.globalAlpha = Math.max(0, Math.min(1, intensity));
      ctx.fillStyle = effect.color ?? "#ff3366";
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    } else drawPost(ctx, effect, intensity, progress, f, W, H);
  }
  const vig = tpl.vignette ?? 0.55;
  if (vig > 0) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${vig})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  if (tpl.grain !== 0)
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.04 + (noise(f, i + 50) + 1) / 2 * 0.06})`;
      ctx.fillRect((noise(f, i + 100) + 1) / 2 * W, (noise(f, i + 200) + 1) / 2 * H, 3, 3);
    }
  ctx.save();
  if (st.scene.all) applyScene(ctx, st.scene, W, H);
  for (const it of items) if (it.z >= OVERLAY_Z) it.run();
  ctx.restore();
}
var SEG = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter(void 0, { granularity: "grapheme" }) : null;
var gCache = /* @__PURE__ */ new Map();
function revealChars(text, frac) {
  let g = gCache.get(text);
  if (!g) {
    g = SEG ? Array.from(SEG.segment(text), (x) => x.segment) : Array.from(text);
    if (gCache.size > 200) gCache.clear();
    gCache.set(text, g);
  }
  return g.slice(0, Math.ceil(g.length * frac)).join("");
}
function drawTexts(ctx, texts, W) {
  for (const t of texts) {
    const { layer, progress } = t;
    ctx.save();
    const family = layer.font ? `${layer.font}, ${FALLBACK_FONT}` : FALLBACK_FONT;
    ctx.font = `${layer.weight ?? 900} ${layer.size}px ${family}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (layer.font) ctx.lineJoin = "round";
    ctx.lineWidth = layer.strokeW ?? layer.size / 14;
    ctx.strokeStyle = layer.stroke ?? "#000";
    const shown = layer.reveal === "chars" ? revealChars(layer.text, Math.min(1, progress * 3)) : layer.text;
    const fade = layer.reveal === "fade" ? Math.min(1, progress * 4) : 1;
    ctx.globalAlpha = Math.max(0, Math.min(1, fade * t.opacity));
    ctx.translate((layer.x ?? W / 2) + t.dx + t.tx, layer.y + t.dy + t.ty);
    ctx.rotate(((layer.rotation ?? 0) + t.rot) * Math.PI / 180);
    if (layer.skew) ctx.transform(1, 0, layer.skew, 1, 0, 0);
    if (t.scale !== 1) ctx.scale(t.scale, t.scale);
    if (layer.box?.color) {
      const b = layer.box, w = ctx.measureText(layer.text ?? "").width, pad = b.pad ?? 20, h = layer.size * 1.15, ga = ctx.globalAlpha;
      ctx.globalAlpha = ga * (b.alpha ?? 1);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-w / 2 - pad, -h / 2 - pad / 2, w + pad * 2, h + pad, Math.min(b.radius ?? 16, (h + pad) / 2));
      else ctx.rect(-w / 2 - pad, -h / 2 - pad / 2, w + pad * 2, h + pad);
      ctx.fill();
      ctx.globalAlpha = ga;
    }
    if (layer.shadow) {
      ctx.shadowColor = layer.shadow.color;
      ctx.shadowBlur = layer.shadow.blur ?? 0;
      ctx.shadowOffsetX = layer.shadow.dx ?? 0;
      ctx.shadowOffsetY = layer.shadow.dy ?? 0;
    }
    if (layer.extrude) {
      const { color, depth, dx = -1, dy = 1 } = layer.extrude;
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      for (let i = depth; i >= 1; i--) {
        ctx.strokeText(shown, dx * i, dy * i);
        ctx.fillText(shown, dx * i, dy * i);
      }
      ctx.shadowColor = "transparent";
      ctx.strokeStyle = layer.stroke ?? "#000";
    }
    ctx.fillStyle = fillFor(ctx, layer.fill ?? layer.color, layer.size);
    if ((layer.strokeW ?? 1) > 0) ctx.strokeText(shown, 0, 0);
    ctx.fillText(shown, 0, 0);
    ctx.restore();
  }
}

// web/src/editor/resize.js
var times = (v, k) => typeof v === "number" ? v * k : Array.isArray(v) ? v.map((p) => p && typeof p.v === "number" ? { ...p, v: p.v * k } : p) : v;
var scaleKeys = (o, keys, k) => {
  if (o) {
    for (const key of keys) if (o[key] != null) o[key] = times(o[key], k);
  }
};
function resizeProject(d, width, height) {
  const fx = width / d.width, fy = height / d.height, k = Math.min(width, height) / Math.min(d.width, d.height);
  for (const list of ["imageLayers", "textLayers", "stickerLayers", "shapeLayers", "lineLayers"]) for (const l of d[list] ?? []) {
    const fullW = list === "shapeLayers" && l.w >= d.width * 0.98, fullH = list === "shapeLayers" && l.h >= d.height * 0.98;
    scaleKeys(l, ["x", "mx"], fx);
    scaleKeys(l, ["y", "my"], fy);
    scaleKeys(l, ["size", "strokeW", "radius"], k);
    scaleKeys(l, ["w"], fullW ? fx : k);
    scaleKeys(l, ["h"], fullH ? fy : k);
    if (list === "lineLayers") scaleKeys(l, ["width"], k);
    scaleKeys(l.shadow, ["blur", "dx", "dy"], k);
    scaleKeys(l.box, ["pad", "radius"], k);
    scaleKeys(l.extrude, ["depth"], k);
  }
  scaleKeys(d.scene, ["x"], fx);
  scaleKeys(d.scene, ["y"], fy);
  d.width = width;
  d.height = height;
}
export {
  renderFrame,
  resizeProject
};
