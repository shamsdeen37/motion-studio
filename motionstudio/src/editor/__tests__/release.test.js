import {it,expect} from 'vitest';
import {addCamMove} from '../cameraMoves';
import {LOOKS,lookCss} from '../filters';
import {EFFECTS} from '../FxPanel';
for(const id of ['push-left','push-right','arc-in','tilt-pulse']){
 it(id+' produces finite ordered keys at three strengths',()=>{
 for(const strength of [.5,1,2]){
 const draft={};addCamMove(draft,id,1,1.5,strength,1080,1920);
 expect(draft.scene.z.length).toBeGreaterThan(1);
 for(const track of Object.values(draft.scene))for(const [i,k] of track.entries()){
 expect(Number.isFinite(k.v)).toBe(true);expect(k.t).toBeGreaterThan(i?track[i-1].t:0);
 }
 }
 });
}
it('release effects and colour looks are available',()=>{
 const fx=EFFECTS.filter(e=>e.id.startsWith('ms-'));expect(fx).toHaveLength(8);
 expect(new Set(fx.map(e=>e.id)).size).toBe(8);
 const looks=LOOKS.filter(e=>e.id.startsWith('ms-'));expect(looks).toHaveLength(8);
 for(const l of looks)expect(lookCss(l,0)).toBe('');
});
