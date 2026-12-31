import {expect,it} from 'vitest';
import {cue} from './ReelTiming';
const track={id:'song',duration:20,name:'Song'};
const fx={src:'sfx:pop',id:'fx'};
const template={duration:12,audioClips:[fx,{id:'music_1',src:'lib:old'}]};
it('aligns a song hit with a picture cut and preserves effects',()=>{
 const clips=cue(template,track,9.25,2.5);
 expect(clips).toEqual([fx,expect.objectContaining({offset:6.75,start:0,end:12,src:'lib:song'})]);
 expect(template.audioClips[1].src).toBe('lib:old');
});
it('accepts an exact fit and rejects silent tails and negative offsets',()=>{
 expect(cue(template,track,8,0)[1].offset).toBe(8);
 expect(()=>cue(template,track,8.01,0)).toThrow();
 expect(()=>cue(template,track,2,3)).toThrow();
 expect(()=>cue(template,track,NaN,0)).toThrow();
});
it('protects custom mixes',()=>{
 for(const audioClips of [[{id:'sound1',src:'lib:track'}],[{id:'music1'},{id:'music2'}]]){
 expect(()=>cue({duration:12,audioClips},track,0,0)).toThrow();
 }
});
