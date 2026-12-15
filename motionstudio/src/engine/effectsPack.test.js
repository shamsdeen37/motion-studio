import { expect, it } from 'vitest';
import { renderFrame } from './renderer';
const mk = () => { const calls = []; const ctx = new Proxy({ canvas: {}, getTransform: () => ({}) }, { get: (t, k) => k in t ? t[k] : (...a) => { calls.push(k); return { addColorStop() { } }; }, set: () => true }); return { ctx, calls }; };
const types = ['flash','shake','rgb-split','glitch','whip','collapse','fade','vslice','spotlight','zoom','blur','pixelate','scanlines','letterbox','tint','spin','swing','bounce','heartbeat','drift','flip','mirror','wave','zoomblur','motionblur','vhs','chroma','filter','glow','leak','strobe','flicker','hslice','iris','curtain','sparkle','confetti','filmgrain','vignette'];
for (const type of types) it('renders ' + type, () => {
  for (const u of [0.01, 0.3, 0.5, 0.99]) {
    const { ctx } = mk(); const img = { width: 100, height: 150 };
    const tpl = { width: 100, height: 200, fps: 30, duration: 2, vignette: 0, grain: 0, beats: [], textLayers: [], imageLayers: [{ slot: 0, start: 0, end: 2 }], effects: [{ type, start: 0, duration: 1, mode: type === 'filter' ? 'duotone' : undefined }] };
    renderFrame(ctx, tpl, [img], u);
  }
});
it('spin covers corners', async () => { const { evaluate } = await import('./animation'); const st = evaluate({ width:1080,height:1920,fps:30,beats:[],imageLayers:[],textLayers:[],effects:[{type:'spin',start:0,duration:1}] }, 0.25); expect(st.camera.zoom).toBeGreaterThan(1); });
