import { sample } from '../engine/animation';
import { upsertKey } from './tracks';

// One-click camera moves for the Camera inspector. Each move writes ordinary keyframes at the playhead, so they can still be fine-tuned
// (drag the picture in the preview, or edit the numbers). `s` = strength: 0.5 small, 1 medium, 2 big.
export const CAM_MOVES = [
    ['zoom-in', 'Zoom in'], ['zoom-out', 'Zoom out'], ['left', 'Move ← left'], ['right', 'Move right →'], ['up', 'Move ↑ up'], ['down', 'Move ↓ down'],
    ['rot-left', 'Rotate ↺ left'], ['rot-right', 'Rotate ↻ right'], ['punch', 'Punch zoom'], ['push-left','Push left'],['push-right','Push right'],['arc-in','Arc in'],['tilt-pulse','Tilt pulse'],['orbit-rise','Orbit rise'],['snap-back','Snap back'],['reset', 'Back to normal'],
];
export const STRENGTHS = [['Small', 0.5], ['Medium', 1], ['Big', 2]];
const DEF = { z: 1, x: 0, y: 0, r: 0 };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/** Keys for one track: a key holding the current value at t, then the new value at t1 (and optionally a middle key). The old keys inside that span are replaced. */
function span(scene, track, t, t1, v1, ease = 'easeInOut', mid = null) {
    const keys = scene[track] ?? [], v0 = sample(keys, t, DEF[track]);
    let out = keys.filter(k => k.t < t - 0.001 || k.t > t1 + 0.001);
    out = upsertKey(out, t, v0);
    if (mid) out = upsertKey(out, mid[0], mid[1], 'easeOut');
    scene[track] = upsertKey(out, t1, v1, ease);
}

/** draft = project draft; t = playhead (absolute seconds); len = seconds the move takes. */
export function addCamMove(draft, id, t, len, s, W, H) {
    const sc = (draft.scene = draft.scene ?? {}), t1 = +(t + Math.max(0.1, len)).toFixed(3), cur = (k) => sample(sc[k], t, DEF[k]);
    switch (id) {
        case 'zoom-in': span(sc, 'z', t, t1, clamp(cur('z') * (1 + 0.3 * s), 0.2, 5)); break;
        case 'zoom-out': span(sc, 'z', t, t1, clamp(cur('z') / (1 + 0.3 * s), 0.2, 5)); break;
        case 'left': span(sc, 'x', t, t1, cur('x') - W * 0.12 * s); break;
        case 'right': span(sc, 'x', t, t1, cur('x') + W * 0.12 * s); break;
        case 'up': span(sc, 'y', t, t1, cur('y') - H * 0.12 * s); break;
        case 'down': span(sc, 'y', t, t1, cur('y') + H * 0.12 * s); break;
        case 'rot-left': span(sc, 'r', t, t1, cur('r') - 8 * s); break;
        case 'rot-right': span(sc, 'r', t, t1, cur('r') + 8 * s); break;
        case 'punch': { const z0 = cur('z'); span(sc, 'z', t, t1, z0, 'easeInOut', [+(t + (t1 - t) * 0.35).toFixed(3), clamp(z0 * (1 + 0.25 * s), 0.2, 5)]); break; }
        case 'push-left':
        case 'push-right': {
            span(sc,'z',t,t1,clamp(cur('z')*(1+.32*s),.2,5));
            span(sc,'x',t,t1,cur('x')+W*.09*s*(id==='push-left'?-1:1)); break;
        }
        case 'arc-in': {
            span(sc,'z',t,t1,clamp(cur('z')*(1+.22*s),.2,5));
            span(sc,'y',t,t1,cur('y')-H*.05*s);
            span(sc,'r',t,t1,cur('r'),'easeInOut',[(t+t1)/2,cur('r')+4*s]);break;
        }
        case 'tilt-pulse': {
            span(sc,'r',t,t1,cur('r'),'easeInOut',[(t+t1)/2,cur('r')-3*s]);
            span(sc,'z',t,t1,cur('z'),'easeInOut',[(t+t1)/2,clamp(cur('z')*(1+.20*s),.2,5)]);break;
        }
        case 'orbit-rise': { span(sc,'z',t,t1,clamp(cur('z')*(1+.19*s),.2,5));span(sc,'y',t,t1,cur('y')-H*.07*s);span(sc,'r',t,t1,cur('r')+3*s,'easeInOut',[(t+t1)/2,cur('r')-2*s]);break; }
        case 'snap-back': { const z=cur('z');span(sc,'z',t,t1,z,'easeOut',[(t+t1)/2,clamp(z*(1+.26*s),.2,5)]);span(sc,'x',t,t1,cur('x'),'easeInOut',[(t+t1)/2,cur('x')+W*.04*s]);break; }
        case 'reset': for (const k of ['z', 'x', 'y', 'r']) if (sc[k]?.length) span(sc, k, t, t1, DEF[k]); break;
        default: break;
    }
}
