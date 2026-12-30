import {it,expect} from 'vitest';
import {motion,packs,popular} from './packs';
it('provides unique bookmarks and strictly pinned online PNG paths',()=>{
 expect(new Set(packs.map(x=>x.id)).size).toBe(packs.length);
 expect(packs.filter(x=>x.online&& !/^https:\/\/cdn\.jsdelivr\.net\/gh\/microsoft\/fluentui-emoji@[a-f0-9]{40}\/assets\/.+\.png$/.test(x.src))).toEqual([]);
 expect(popular.some(x=>x.online)).toBe(true);
});
it('keeps all animation keys in the selected segment',()=>{
 for(const mode of ['Pop','Wiggle','Bounce']){
  const keys=Object.values(motion(mode,2.43))[0];
  expect(keys[0].t).toBe(0);expect(keys.at(-1).t).toBe(2.43);
  expect(keys.some(k=>k.v!==keys[0].v)).toBe(true);
 }
 expect(motion('Still',3)).toEqual({});
});
