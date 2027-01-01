// @vitest-environment jsdom
import {it,vi,expect,afterEach,beforeEach} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import CardMusic from './pages/CardMusic';
import MediaWait from './components/MediaWait';
import {call} from './pages/adminApi';
vi.mock('./pages/adminApi',()=>({call:vi.fn(),getUser:()=>({role:'admin'}),can:()=>true}));
vi.mock('./audio/library',()=>({listMusic:async()=>[{name:'Rain',id:'rain',duration:6}],musicUrl:()=>'/rain'}));
vi.mock('./pages/PrelookDownload',()=>({default:({item})=><span>Playing {item.localBody.audioClips[0].name}</span>}));
beforeEach(()=>{
 HTMLDialogElement.prototype.showModal=function(){this.open=true};
 HTMLDialogElement.prototype.close=function(){this.open=false};
});
afterEach(()=>{cleanup();vi.useRealTimers();vi.clearAllMocks()});
it('hides fast imports, shows delayed imports and closes after cutout',()=>{
 vi.useFakeTimers();
 const {rerender}=render(<MediaWait progress={{done:0,total:3}}/>);
 act(()=>vi.advanceTimersByTime(400));
 expect(screen.queryByRole('dialog')).toBeNull();
 act(()=>vi.advanceTimersByTime(55));
 expect(screen.getByRole('dialog')).toBeTruthy();
 rerender(<MediaWait progress={{done:1,total:3}}/>);
 expect(screen.getByText('1 of 3 files processed')).toBeTruthy();
 rerender(<MediaWait cut="Processing"/>);
 expect(screen.getByText('Removing background')).toBeTruthy();
 rerender(<MediaWait/>);
 expect(screen.queryByRole('dialog')).toBeNull();
});
it('hiding progress leaves the task running without further popups',()=>{
 vi.useFakeTimers();
 const {rerender}=render(<MediaWait cut="Loading"/>);
 act(()=>vi.advanceTimersByTime(500));
 fireEvent.click(screen.getByText('Hide progress'));
 rerender(<MediaWait cut="Processing"/>);act(()=>vi.advanceTimersByTime(600));
 expect(screen.queryByRole('dialog')).toBeNull();
});
const body={id:'one',duration:12};
it('previews and changes a local JSON draft without saving a server template',async()=>{
 const save=vi.fn(),draft={key:'d'};
 render(<CardMusic target={{draft,name:'Dawn',body}} close={()=>{}} onDraft={save}/>);
 fireEvent.click(await screen.findByText('Use song'));
 fireEvent.click(screen.getByText('Preview'));
 expect(screen.getByText('Playing Rain')).toBeTruthy();
 fireEvent.click(screen.getByText('Save to draft'));
 await waitFor(()=>expect(save).toHaveBeenCalledOnce());
 expect(save.mock.calls[0][1].audioClips[0].src).toBe('lib:rain');
 expect(body.audioClips).toBeUndefined();
 expect(call).not.toHaveBeenCalled();
});
for(const status of ['approved','review','draft'])it('saves '+status+' with revision check without approving',async()=>{
 const target={id:'one',name:'Dawn',v:7,status};
 call.mockResolvedValueOnce({...target,editable:true,body}).mockResolvedValueOnce({ok:true});
 const saved=vi.fn();
 render(<CardMusic target={target} close={()=>{}} onSaved={saved}/>);
 fireEvent.click(await screen.findByText('Use song'));
 fireEvent.click(screen.getByText(status==='approved'?'Update live music':'Save music'));
 await waitFor(()=>expect(saved).toHaveBeenCalledWith('one'));
 expect(call).toHaveBeenCalledTimes(2);
 expect(call.mock.calls[1]).toMatchObject(['/admin/templates/one',{method:'PUT',body:{expectedVersion:7,body:{audioClips:[{src:'lib:rain'}]}}}]);
});
it('blocks changes to a stale item',async()=>{
 const target={id:'one',name:'Dawn',v:7,status:'approved'};
 call.mockResolvedValueOnce({...target,editable:true,v:8,body});
 render(<CardMusic target={target} close={()=>{}}/>);
 expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.queryByText('Use song')).toBeNull();
});
