import {it,expect} from 'vitest';
import {EFFECTS} from '../FxPanel';
import {LOOKS,lookCss} from '../filters';
import {addCamMove} from '../cameraMoves';
it('provides six unique new effect presets with finite durations',()=>{const v=EFFECTS.filter(x=>x.id.startsWith('v2-'));expect(v).toHaveLength(6);expect(new Set(v.map(x=>x.id)).size).toBe(6);for(const x of v)expect(x.fx.duration).toBeGreaterThan(0)});
it('provides six adjustable new colour looks',()=>{const v=LOOKS.filter(x=>x.id.startsWith('v2-'));expect(v).toHaveLength(6);for(const x of v)expect(lookCss(x,0)).toBe('')});
it('generates finite, ordered orbit and snap-back keys',()=>{for(const id of ['orbit-rise','snap-back'])for(const strength of [.5,1,2]){const d={};addCamMove(d,id,1,1.5,strength,1080,1920);for(const track of Object.values(d.scene))for(let i=0;i<track.length;i++){expect(Number.isFinite(track[i].v)).toBe(true);expect(track[i].t).toBeGreaterThan(i?track[i-1].t:0)}}});
