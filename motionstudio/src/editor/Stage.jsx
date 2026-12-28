import { useEffect, useMemo, useRef, useState } from 'react';
import { renderFrame } from '../engine/renderer';
import { aabb, cameraFrame, computeFrames, pickFrame } from './geometry';
import { getLayer } from './ops';
import { camMove, camRotate, camZoom, moveLayer, movePoint, normDeg, rotateLayer, scaleLayer, snapMove, snapRotation } from './gestures';

const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const pts = (poly) => poly.map(p => p.join(',')).join(' ');
const isSel = (f, sel) => !!sel && f.kind === sel.kind && f.i === sel.i;

/**
 * The preview: draws the frame and lets you grab things in it like CapCut / InShot.
 *  - click selects (front-most layer under the pointer), click on empty space deselects
 *  - drag moves, corner handles scale, the round handle on top rotates, double-click edits text
 *  - snaps to the canvas centre and edges (hold Alt to turn snapping off); Shift = 15° rotation steps
 *  - a whole drag is ONE undo step (begin/end), no matter how long it takes
 */
import MaskHandle from './MaskHandle';

export default function Stage({ tpl, sources, time, playing, onPause, fontTick, sel, setSel, commit, begin, end, zoom = 1, autoKey = true, safeGuides = false, onEditText }) {
    const box = useRef(null), cv = useRef(null), vp = useRef(null);
    const [avail, setAvail] = useState({ w: 0, h: 0 });
    const [guides, setGuides] = useState(null), [hover, setHover] = useState(null), [dragging, setDragging] = useState(false), [editing, setEditing] = useState(null);
    const W = tpl.width, H = tpl.height;

    useEffect(() => {
        const ro = new ResizeObserver(([e]) => setAvail({ w: e.contentRect.width, h: e.contentRect.height }));
        ro.observe(box.current);
        return () => ro.disconnect();
    }, []);
    // k = screen pixels per template pixel. "zoom" < 1 shrinks the preview inside the stage.
    const k = Math.max(0.02, Math.min((avail.w - 16) / W, (avail.h - 16) / H)) * zoom;
    const dw = Math.round(W * k), dh = Math.round(H * k);
    const ph = Math.max(1,Math.min(720,Math.round(1440*H/W))), pw = Math.max(1,Math.min(1440,Math.round(ph*W/H)));
    const t = Math.min(time, tpl.duration - 1 / tpl.fps);

    useEffect(() => {
        const c = cv.current, ctx = c.getContext('2d');
        ctx.save();
        ctx.scale(c.width / W, c.height / H);
        renderFrame(ctx, tpl, sources, t);
        ctx.restore();
    }, [t, tpl, sources, fontTick, pw, ph, W, H]);

    const measure = useMemo(() => { const ctx = document.createElement('canvas').getContext('2d'); return (font, text) => { ctx.font = font; return ctx.measureText(text).width; }; }, []);
    const frames = useMemo(() => (playing ? [] : computeFrames(tpl, sources, t, measure)), [playing, tpl, sources, t, measure, fontTick]);
    const cur = sel ? frames.find(f => isSel(f, sel)) : null;
    // dotted camera reference: shown while the Camera is selected or has keyframes
    const camOn = sel?.kind === 'scene' || ['z', 'x', 'y', 'r'].some(k => tpl.scene?.[k]?.length);
    const cam = camOn && !playing ? cameraFrame(tpl, t) : null;
    const camSel = sel?.kind === 'scene' && !playing; // camera selected: dragging the picture moves the camera and sets keyframes
    const ef = editing != null ? frames.find(f => f.kind === 'text' && f.i === editing) : null;
    useEffect(() => { if (editing != null && !ef && !playing) setEditing(null); }, [editing, ef, playing]);

    const toT = (e) => { const r = vp.current.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };

    function startDrag(e, frame, mode, idx) {
        e.preventDefault();
        const p0 = toT(e), snap = clone(getLayer(tpl, frame)), bb = aabb(frame.corners), z = frame.sceneZ ?? 1, th = 7 / k;
        const lay = getLayer(tpl, frame), opts = { autoKey, lt: clamp(t - (lay.start ?? 0), 0, (lay.end ?? 0) - (lay.start ?? 0)) };
        const c = frame.center, d0 = Math.max(1, Math.hypot(p0[0] - c[0], p0[1] - c[1])), a0 = Math.atan2(p0[1] - c[1], p0[0] - c[0]);
        let moved = false;
        begin(); setDragging(true);
        const move = (ev) => {
            const p = toT(ev);
            if (mode === 'move') {
                const dx = p[0] - p0[0], dy = p[1] - p0[1];
                if (!moved && Math.hypot(dx, dy) * k < 3) return; // a click, not a drag
                moved = true;
                const s = ev.altKey ? { dx, dy, guideX: null, guideY: null } : snapMove(bb, dx, dy, W, H, th);
                setGuides({ x: s.guideX, y: s.guideY });
                const [ddx, ddy] = frame.sceneDelta ? frame.sceneDelta(s.dx, s.dy) : [s.dx / z, s.dy / z]; // through the camera's zoom + rotation
                commit(d => moveLayer(getLayer(d, frame), frame.kind, snap, ddx, ddy, W, H, opts));
            } else if (mode === 'scale') {
                const r = Math.hypot(p[0] - c[0], p[1] - c[1]) / d0;
                commit(d => scaleLayer(getLayer(d, frame), frame.kind, snap, r, opts));
            } else if (mode === 'rotate') {
                let dd = normDeg(((Math.atan2(p[1] - c[1], p[0] - c[0]) - a0) * 180) / Math.PI);
                dd = snapRotation(frame.rotation, dd, ev.shiftKey);
                commit(d => rotateLayer(getLayer(d, frame), frame.kind, snap, dd, opts));
            } else if (mode === 'point') { const q = frame.fromScreen ? frame.fromScreen(p) : p; commit(d => movePoint(getLayer(d, frame), idx, q[0], q[1], W, H)); }
        };
        const up = () => {
            window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
            end(); setDragging(false); setGuides(null);
        };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    }

    // Camera drag: move = drag anywhere, zoom = corner dots, rotate = round dot. Every drag sets keyframes at the playhead.
    function startCam(e, mode) {
        e.preventDefault(); e.stopPropagation();
        const p0 = toT(e), snap = clone(tpl.scene ?? {}), tt = clamp(t, 0, tpl.duration), c = cam?.center ?? [W / 2, H / 2];
        const d0 = Math.max(1, Math.hypot(p0[0] - c[0], p0[1] - c[1])), a0 = Math.atan2(p0[1] - c[1], p0[0] - c[0]);
        let moved = false;
        begin(); setDragging(true);
        const move = (ev) => {
            const p = toT(ev);
            if (mode === 'move') {
                const dx = p[0] - p0[0], dy = p[1] - p0[1];
                if (!moved && Math.hypot(dx, dy) * k < 3) return;
                moved = true; commit(d => { d.scene = d.scene ?? {}; camMove(d.scene, snap, tt, dx, dy); });
            } else if (mode === 'zoom') {
                const r = Math.hypot(p[0] - c[0], p[1] - c[1]) / d0; commit(d => { d.scene = d.scene ?? {}; camZoom(d.scene, snap, tt, r); });
            } else {
                let dd = normDeg(((Math.atan2(p[1] - c[1], p[0] - c[0]) - a0) * 180) / Math.PI);
                if (ev.shiftKey) dd = Math.round(dd / 15) * 15;
                commit(d => { d.scene = d.scene ?? {}; camRotate(d.scene, snap, tt, dd); });
            }
        };
        const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); end(); setDragging(false); };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    }

    const tap = useRef(null);
    const onUp = (e) => { const t = tap.current; tap.current = null; if (t && !playing && Math.hypot(e.clientX - t.x, e.clientY - t.y) < 6 && Date.now() - t.t < 400) setEditing(t.i); };
    const onDown = (e) => {
        if (e.button !== 0 || editing != null) return;
        if (playing) { onPause?.(); return; }
        if (camSel) { startCam(e, 'move'); return; }
        const f = pickFrame(frames, toT(e), 10 / k, sel);
        if (!f) { setSel(null); return; }
        tap.current = f.kind === 'text' && sel?.kind === 'text' && sel.i === f.i ? { i: f.i, x: e.clientX, y: e.clientY, t: Date.now() } : null; // a quick tap on text that is already selected edits it
        setSel({ kind: f.kind, i: f.i });
        startDrag(e, f, 'move');
    };
    const onMove = (e) => {
        if (dragging || playing || camSel || e.pointerType === 'touch') return;
        const f = pickFrame(frames, toT(e), 10 / k, sel), key = f ? f.kind + ':' + f.i : null;
        setHover(h => (h === key ? h : key));
    };
    const onDbl = (e) => {
        if (playing) return;
        const f = pickFrame(frames, toT(e), 10 / k, sel);
        if (f?.kind === 'text') { setSel({ kind: 'text', i: f.i }); setEditing(f.i); }
    };

    const hoverFrame = hover && !dragging ? frames.find(f => f.kind + ':' + f.i === hover && !isSel(f, sel)) : null;
    const r = 6.5 / k, ring = 1.6 / k;

    // handles of the selected frame
    let handles = null;
    if (cur) {
        const o = cur.outline;
        if (cur.handles === 'box') {
            const top = [(o[0][0] + o[1][0]) / 2, (o[0][1] + o[1][1]) / 2], mid = [(o[0][0] + o[2][0]) / 2, (o[0][1] + o[2][1]) / 2];
            const dl = Math.hypot(top[0] - mid[0], top[1] - mid[1]) || 1, dir = [(top[0] - mid[0]) / dl, (top[1] - mid[1]) / dl];
            const rot = [top[0] + (dir[0] * 28) / k, top[1] + (dir[1] * 28) / k];
            handles = (<g>
                <line x1={top[0]} y1={top[1]} x2={rot[0]} y2={rot[1]} className="ed-frame" vectorEffect="non-scaling-stroke" />
                {o.map((c, n) => <circle key={n} cx={c[0]} cy={c[1]} r={r} className="ed-h-dot" style={{ cursor: n % 2 ? 'nesw-resize' : 'nwse-resize' }} strokeWidth={ring} onPointerDown={(e) => { e.stopPropagation(); startDrag(e, cur, 'scale'); }} />)}
                <circle cx={rot[0]} cy={rot[1]} r={r * 1.15} className="ed-h-dot rot" style={{ cursor: 'grab' }} strokeWidth={ring} onPointerDown={(e) => { e.stopPropagation(); startDrag(e, cur, 'rotate'); }} />
            </g>);
        } else if (cur.handles === 'points') {
            handles = (<g>
                <polyline points={pts(cur.points)} className="ed-frame dashed" fill="none" vectorEffect="non-scaling-stroke" />
                {cur.points.map((c, n) => <circle key={n} cx={c[0]} cy={c[1]} r={r * 1.2} className="ed-h-dot" style={{ cursor: 'move' }} strokeWidth={ring} onPointerDown={(e) => { e.stopPropagation(); startDrag(e, cur, 'point', n); }} />)}
            </g>);
        }
    }

    let camHandles = null;
    if (camSel && cam) {
        const ins = 16 / k, rotAt = [W / 2, 40 / k];
        camHandles = (<g>
            <line x1={W / 2} y1={0} x2={rotAt[0]} y2={rotAt[1]} className="ed-cam" vectorEffect="non-scaling-stroke" />
            {[[ins, ins], [W - ins, ins], [W - ins, H - ins], [ins, H - ins]].map((c, n) => <circle key={n} cx={c[0]} cy={c[1]} r={r} className="ed-h-dot" style={{ cursor: n % 2 ? 'nesw-resize' : 'nwse-resize' }} strokeWidth={ring} onPointerDown={(e) => startCam(e, 'zoom')} />)}
            <circle cx={rotAt[0]} cy={rotAt[1]} r={r * 1.15} className="ed-h-dot rot" style={{ cursor: 'grab' }} strokeWidth={ring} onPointerDown={(e) => startCam(e, 'rotate')} />
        </g>);
    }

    const editLayer = editing != null ? tpl.textLayers[editing] : null;
    return (<div className="ed-canvaswrap" ref={box}>
        <div ref={vp} className="ed-viewport" style={{ width: dw, height: dh, cursor: dragging ? 'grabbing' : hover || camSel ? 'move' : 'default' }}
            onPointerDown={onDown} onPointerUp={onUp} onPointerMove={onMove} onPointerLeave={() => setHover(null)} onDoubleClick={onDbl}>
            <canvas ref={cv} width={pw} height={ph} />
            {!playing && sel?.kind === 'image' && tpl.imageLayers[sel.i]?.mask && <MaskHandle layer={tpl.imageLayers[sel.i]} index={sel.i} width={dw} height={dh} commit={commit}/>}
            {!playing && safeGuides && <div className="safe-guide" aria-hidden="true"><i/><span>Safe area (approx.)</span></div>}
            {!playing && <svg className="ed-ov" viewBox={`0 0 ${W} ${H}`} width={dw} height={dh}>
                {cam && <g>
                    <rect x={0} y={0} width={W} height={H} className="ed-cam view" vectorEffect="non-scaling-stroke" />
                    {!cam.rest && <polygon points={pts(cam.corners)} className="ed-cam" vectorEffect="non-scaling-stroke" />}
                    <text x={10 / k} y={22 / k} className="ed-cam-label" fontSize={13 / k}>CAMERA{cam.rest ? '' : ` · ${cam.z.toFixed(2)}×${cam.r ? ` · ${cam.r.toFixed(1)}°` : ''}`}</text>
                </g>}
                {guides?.x != null && <line x1={guides.x} x2={guides.x} y1={-40} y2={H + 40} className="ed-guide" vectorEffect="non-scaling-stroke" />}
                {guides?.y != null && <line y1={guides.y} y2={guides.y} x1={-40} x2={W + 40} className="ed-guide" vectorEffect="non-scaling-stroke" />}
                {hoverFrame && <polygon points={pts(hoverFrame.outline)} className="ed-hover" vectorEffect="non-scaling-stroke" />}
                {cur && <><polygon points={pts(cur.outline)} className="ed-frame-shadow" vectorEffect="non-scaling-stroke" /><polygon points={pts(cur.outline)} className="ed-frame" vectorEffect="non-scaling-stroke" /></>}
                {handles}
                {camHandles}
            </svg>}
            {!playing && <button className={'ed-camchip' + (camSel ? ' on' : '')} title={camSel ? 'Camera selected: drag the picture to move it, corner dots zoom, round dot rotates. Each drag sets keyframes at the playhead.' : 'Select the camera to drag it'} onPointerDown={e => e.stopPropagation()} onClick={() => setSel(camSel ? null : { kind: 'scene', i: 0 })}>🎥 Camera</button>}
            {ef && editLayer && <input className="ed-textedit" autoFocus value={editLayer.text}
                style={{ left: ef.center[0] * k, top: ef.center[1] * k, width: Math.min(dw - 8, 230) }}
                onFocus={begin} onBlur={() => { end(); setEditing(null); }} onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}
                onChange={e => onEditText(editing, e.target.value)} onKeyDown={e => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); e.stopPropagation(); }} />}
        </div>
    </div>);
}
