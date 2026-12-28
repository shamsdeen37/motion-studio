// @vitest-environment jsdom
import {it,expect,vi} from 'vitest';
import {render,fireEvent} from '@testing-library/react';
import SourceCut from '../SourceCut';
import {musicServer} from '../../audio/library';
it('uses the API catalog for backend origins and preserves standalone servers',()=>{
 const api='http://127.0.0.1:8787/api';
 expect(musicServer('http://127.0.0.1:8787/',api)).toBe('');
 expect(musicServer('https://songs.example.com/',api)).toBe('https://songs.example.com');
});
it('trims both ends before adding and makes an unequal split',()=>{
 HTMLDialogElement.prototype.showModal=vi.fn();HTMLDialogElement.prototype.close=vi.fn();
 const apply=vi.fn();
 const v=render(<SourceCut adding buffer={{duration:90,getChannelData:()=>new Float32Array(1000)}} clip={{start:0,end:90}} duration={90} onApply={apply}/>);
 const move=(label,value)=>fireEvent.change(v.getByLabelText(label),{target:{value}});
 move('Trim start',40);move('Trim end',50);move('Split position',.3);
 fireEvent.click(v.getByText('Split here'));
 move('Source position',73);
 expect(apply).not.toHaveBeenCalled();
 fireEvent.click(v.getByText('Add cuts'));
 expect(apply).toHaveBeenCalledWith([{offset:40,length:3},{offset:73,length:7}]);
});
