// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import {render,fireEvent} from '@testing-library/react';
import {makeCuts} from '../sourceCuts';
import SourceCut from '../SourceCut';
import {splitLayer} from '../ops';
import {toCfg} from '../../audio/sounds';
const clip={id:'music1',name:'song',start:0,end:12,offset:0,fileDuration:90,src:'original',volume:.6};
const uid=()=>crypto.randomUUID();
it('uses the full source after a split and replaces just the second half',()=>{
    const d={audioClips:[{...clip}]};
    splitLayer(d,'sound',0,6);
    const first=structuredClone(d.audioClips[0]);
    const next=makeCuts(d.audioClips[1],[{offset:40,length:2},{offset:76,length:4}],12,90,uid);
    d.audioClips.splice(1,1,...next);
    expect(d.audioClips[0]).toEqual(first);
    expect(next.map(toCfg).map(c=>[c.start,c.trimStart,c.trimEnd])).toEqual([[6,40,42],[8,76,80]]);
    expect(next[1].end).toBe(12);
    expect(next[0].id).not.toBe(next[1].id);
    expect(makeCuts(next[0],[{offset:86,length:2}],12,90,uid)[0].offset).toBe(86);
});
it('bounds the new sequence to the movie and accounts for speed',()=>{
    const c={...clip,end:90,speed:2,loop:true};
    const cut=makeCuts(c,[{offset:66,length:12}],12,90,uid)[0];
    expect(cut.loop).toBeUndefined();
    expect(toCfg(cut).trimEnd).toBe(90);
    for(const p of [{offset:0,length:13},{offset:67,length:12}])expect(()=>makeCuts(c,[p],12,90,uid)).toThrow();
});
it('drafts multiple regions and only applies on confirmation',()=>{
    HTMLDialogElement.prototype.showModal=vi.fn();HTMLDialogElement.prototype.close=vi.fn();
    const apply=vi.fn(),cancel=vi.fn();
    const v=render(<SourceCut buffer={{duration:90,getChannelData:()=>new Float32Array(800)}} clip={clip} duration={12} onApply={apply} onCancel={cancel}/>);
    fireEvent.click(v.getByText('Split part in half'));
    fireEvent.change(v.getByLabelText('Source position'),{target:{value:'70'}});
    expect(apply).not.toHaveBeenCalled();
    fireEvent.click(v.getByText('Apply'));
    expect(apply).toHaveBeenCalledWith([{offset:0,length:6},{offset:70,length:6}]);
});
