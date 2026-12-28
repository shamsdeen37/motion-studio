// @vitest-environment jsdom
import {afterEach,it,expect,vi} from 'vitest';
import {render,screen,cleanup,fireEvent,act} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import TemplateCard from './TemplateCard';
vi.mock('../templates/apiConfig',()=>({API:'https://example.invalid/api'}));
const card={id:'clip',name:'Clip',duration:10,requiredImages:1};
const mount=()=>render(<MemoryRouter><TemplateCard t={card}/><TemplateCard t={{...card,id:'other',name:'Other'}}/></MemoryRouter>);
afterEach(()=>{cleanup();vi.useRealTimers();vi.unstubAllGlobals()});
it('uses a preview sheet after hover intent and cancels on leave',()=>{
 vi.useFakeTimers();let src='';vi.stubGlobal('Image',class{set src(v){src=v}removeAttribute(){}});
 mount();const el=screen.getByRole('link',{name:'Open Clip'});
 fireEvent.pointerEnter(el,{pointerType:'mouse'});expect(src).toBe('');
 act(()=>vi.advanceTimersByTime(240));expect(src).toContain('/clip/preview.jpg');
 fireEvent.pointerLeave(el,{pointerType:'mouse'});expect(document.querySelector('canvas')).toBeNull()
});
it('touch waits for Play, switches cards and offers retry after timeout',()=>{
 vi.useFakeTimers();mount();fireEvent.pointerEnter(screen.getByText('Clip',{selector:'strong'}),{pointerType:'touch'});
 act(()=>vi.advanceTimersByTime(300));expect(document.querySelector('canvas')).toBeNull();
 fireEvent.click(screen.getByLabelText('Play preview of Clip'));fireEvent.click(screen.getByLabelText('Play preview of Other'));
 expect(document.querySelectorAll('canvas')).toHaveLength(1);
 act(()=>vi.advanceTimersByTime(15000));expect(screen.getByLabelText('Retry preview of Other')).toBeTruthy()
});
