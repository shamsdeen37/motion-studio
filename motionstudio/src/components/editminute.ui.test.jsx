// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import {render,act} from '@testing-library/react';
import TemplatePreview from './TemplatePreview';
import {defaultLayer} from '../editor/ops';
vi.mock('../templates/apiConfig',()=>({API:'https://example.invalid/api'}));
it('uses contain for new photos',()=>expect(defaultLayer('image',0,1080,1920).fit).toBe('contain'));
it('replays a decoded sheet and reloads when the revision changes',()=>{
 const requests=[];
 vi.stubGlobal('Image',class {naturalWidth=800;naturalHeight=800;set src(value){requests.push(this)}removeAttribute(){}});
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({drawImage:vi.fn()});
 const ready=vi.fn(),fail=vi.fn();
 const play=v=>render(<TemplatePreview t={{id:'test',v,duration:3}} ready={ready} fail={fail}/>);
 try{
 const first=play(1);act(()=>requests[0].onload());first.unmount();
 const second=play(1);second.unmount();
 expect(requests).toHaveLength(1);expect(ready).toHaveBeenCalledTimes(2);
 play(2).unmount();expect(requests).toHaveLength(2);expect(fail).not.toHaveBeenCalled();
 }finally{vi.restoreAllMocks();vi.unstubAllGlobals()}
});
