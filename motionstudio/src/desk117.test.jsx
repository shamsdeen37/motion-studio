// @vitest-environment jsdom
import {it,vi,expect,afterEach} from 'vitest';
import {fireEvent,render,screen,cleanup,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {setSong,mainSong,initialTags,rights} from './pages/soundtrack';
import {suggest} from './templates/autoTag';
import {call} from './pages/adminApi';
import TrackLinks from './pages/TrackLinks';
import SoundPicker from './pages/SoundPicker';
import Published from './pages/Published';
import {loadManifest} from './templates/catalog';
vi.mock('./templates/catalog',()=>({loadManifest:vi.fn(),resetCatalog:vi.fn()}));
vi.mock('./pages/adminApi',()=>({call:vi.fn(),getUser:()=>({role:'admin'}),can:()=>true,ownOnly:u=>u.role==='creator'}));
vi.mock('./audio/library',()=>({listMusic:async()=>[{id:'wave',name:'Wave',duration:9}],musicUrl:()=>'/file/wave'}));
vi.mock('./components/TemplateCard',()=>({default:({t})=><span>{t.name}</span>}));
const song={id:'rain',duration:4,name:'Rain'};
const template={name:'Dawn',id:'a',v:1,status:'approved'};
afterEach(()=>{cleanup();vi.restoreAllMocks();call.mockReset()});
it('keeps extra clips and loops a selected main song across the template',()=>{
 const fx={id:'sound1',src:'sfx:air'},body={duration:12,audio:{name:'local'},audioClips:[fx,{id:'music1'}]};
 setSong(body,song);setSong(body,song);
 expect(body.audio).toBeUndefined();expect(body.audioClips).toHaveLength(2);
 expect(mainSong(body)).toMatchObject({start:0,end:12,fileDuration:4,loop:true,src:'lib:rain'});
 setSong(body,null);expect(body.audioClips).toEqual([fx]);
 expect(rights).toEqual(['Free','AI generated','Own','Licensed']);
});
it('keeps manual tags and finds title and layer terms',()=>{
 const tags=initialTags('Handmade, handmade',{name:'Tamil Dreams',textLayers:[{text:'our wedding'}]},'',{tags:['wedding']},suggest);
 expect(tags.split(', ')).toEqual(['handmade','wedding','tamil','dreams']);
});
it('plays and picks tracks with no automatic audio fetch',async()=>{
 const choose=vi.fn();render(<SoundPicker body={{}} onSelect={choose}/>);
 fireEvent.click(screen.getByText(/Template music/));
 expect((await screen.findByLabelText('Listen to Wave')).preload).toBe('none');
 fireEvent.click(screen.getByText('Use song'));expect(choose.mock.calls[0][0].id).toBe('wave');
});
it('exposes only editable drafts for creators',async()=>{
 render(<TrackLinks song={song} user={{role:'creator'}} items={[template,{...template,id:'b',status:'draft',name:'My draft'}]}/>);
 fireEvent.click(screen.getByText(/Assigned templates/));
 await screen.findByText('My draft');expect(screen.queryByText('Dawn')).toBeNull();
});
it('saves assignment with version guard and refreshes the library',async()=>{
 const refresh=vi.fn();vi.spyOn(window,'confirm').mockReturnValue(true);
 call.mockResolvedValueOnce({...template,body:{duration:12}}).mockResolvedValueOnce({ok:true});
 render(<TrackLinks song={song} user={{role:'admin'}} items={[template]} refresh={refresh}/>);
 fireEvent.click(screen.getByText(/Assigned templates/));fireEvent.click(await screen.findByText('Assign'));
 await waitFor(()=>expect(refresh).toHaveBeenCalledOnce());
 expect(call.mock.calls[1][1].body).toMatchObject({expectedVersion:1,body:{audioClips:[{src:'lib:rain'}]}});
});
it('never saves a stale template',async()=>{
 vi.spyOn(window,'confirm').mockReturnValue(true);call.mockResolvedValueOnce({...template,v:2});
 render(<TrackLinks song={song} user={{role:'admin'}} items={[template]}/>);
 fireEvent.click(screen.getByText(/Assigned templates/));fireEvent.click(await screen.findByText('Assign'));
 await screen.findByText(/Template changed/);expect(call).toHaveBeenCalledOnce();
});
it('shows published only and offers both media paths',async()=>{
 loadManifest.mockResolvedValue({items:[template,{id:'b',name:'Private',status:'draft'}]});
 const download=vi.fn();render(<MemoryRouter><Published download={download}/></MemoryRouter>);
 await screen.findByText('Dawn');expect(screen.queryByText('Private')).toBeNull();
 fireEvent.click(screen.getByText('Sample video'));expect(download).toHaveBeenCalledWith({...template,publicPreview:true});
 expect(screen.getByText('Use my media').getAttribute('href')).toBe('/editor/a');
});
