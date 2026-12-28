import {it,expect,vi} from 'vitest';
import {allowExport} from './audioCheck';
const project={duration:12,audioClips:[{src:'lib:1',start:0,end:6,name:'Intro'},{src:'b',start:6,end:12}]};
it.each([true,false])('respects the missing music decision %s',decision=>{
 const ask=vi.fn(()=>decision);
 expect(allowExport(project,null,{b:{}},ask)).toBe(decision);
 expect(ask).toHaveBeenCalledWith(expect.stringContaining('Intro'));
});
it('does not interrupt a complete or intentionally silent mix',()=>{
 const ask=vi.fn();
 expect(allowExport(project,null,{'lib:1':{},b:{}},ask)).toBe(true);
 expect(allowExport({duration:12,audioClips:[{muted:true},{hidden:true},{volume:0},{start:12},{end:0}]},null,{},ask)).toBe(true);
 expect(ask).not.toHaveBeenCalled();
});
it('checks legacy music too',()=>expect(allowExport({duration:12,audio:{}},null,{},()=>false)).toBe(false));
