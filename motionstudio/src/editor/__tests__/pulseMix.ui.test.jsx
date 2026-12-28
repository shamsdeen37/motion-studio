// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import {render,fireEvent} from '@testing-library/react';
import TrackMix from '../TrackMix';
import {setTransition,removeTransition} from '../cuts';
for(const id of ['drift','rise','sweep','orbit','roll','focus','drop','rush']){
    it(id+' applies and restores the cut',()=>{
        const d={width:720,height:1280,duration:4,imageLayers:[{start:0,end:2},{start:2,end:4}],effects:[]};
        expect(setTransition(d,0,1,id,.6)).toBe(true);
        expect(d.imageLayers[0].txOut).toBe(id);
        expect(d.imageLayers[1].opacity[0].v).toBe(0);
        removeTransition(d,0,1);
        expect(d.imageLayers[0].end).toBe(2);
        expect(d.imageLayers[1].start).toBe(2);
    });
}
it('mixes a selected track independently and preserves duration when moving',()=>{
    const d={duration:12,audioClips:['a','b'].map(id=>({id,start:0,end:5,fileDuration:10,volume:1}))};
    const view=render(<TrackMix project={d} selected={1} pause={vi.fn()} commit={fn=>fn(d)}/>);
    const move=(label,value)=>fireEvent.change(view.getByLabelText(label),{target:{value}});
    move('Volume',.5);
    move('Timeline start',2);
    expect(d.audioClips[1]).toMatchObject({volume:.5,start:2,end:7});
    expect(d.audioClips[0].volume).toBe(1);
});
