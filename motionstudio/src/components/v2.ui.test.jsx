// @vitest-environment jsdom
import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import TemplateCard from './TemplateCard';
import Layout from './Layout';
import EditorHelp from '../editor/EditorHelp';
afterEach(cleanup);
it('catalog card opens the editor without fetching or downloading a timeline on hover',()=>{const spy=vi.spyOn(globalThis,'fetch');const t={id:'test_1',name:'Reel',category:'general',lang:'en',duration:12,requiredImages:3,width:1080,height:1920};render(<MemoryRouter><TemplateCard t={t} tax={{categories:[],festivals:[]}}/></MemoryRouter>);const link=screen.getByRole('link',{name:'Open Reel'});expect(link.getAttribute('href')).toBe('/editor/test_1');fireEvent.pointerEnter(link,{pointerType:'mouse'});expect(spy).not.toHaveBeenCalled();expect(link.hasAttribute('download')).toBe(false);spy.mockRestore()});
it('primary navigation exposes the three creative areas and a real brand icon',()=>{render(<MemoryRouter><Layout/></MemoryRouter>);expect(screen.getByRole('link',{name:'Templates'}).getAttribute('href')).toBe('/explore');expect(screen.getByRole('link',{name:'Video editor'})).toBeTruthy();expect(screen.getByRole('link',{name:'Photo editor'})).toBeTruthy();expect(document.querySelector('.nav img').getAttribute('src')).toMatch(/favicon\.svg$/)});
it('editor shortcut guide closes with a real control',()=>{HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};const close=vi.fn();render(<EditorHelp onClose={close}/>);expect(screen.getByText('Editor guide')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Done'}));expect(close).toHaveBeenCalled()});
it('rejects unsafe reference URLs and does not embed a spoofed host',async()=>{const {reelOf}=await import('../editor/EntryGate');expect(reelOf('javascript:alert(1)')).toBeNull();expect(reelOf('https://user:secret@example.com/reel')).toBeNull();expect(reelOf('https://evil.example/instagram.com/reel/hello').frame).toBeNull();expect(reelOf('https://www.instagram.com/reel/hello/').frame).toBe('https://www.instagram.com/reel/hello/embed')});
