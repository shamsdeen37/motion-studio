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
it('touch waits for Play, plays concurrent cards and offers retry after timeout',()=>{
 vi.useFakeTimers();mount();fireEvent.pointerEnter(screen.getByText('Clip',{selector:'strong'}),{pointerType:'touch'});
 act(()=>vi.advanceTimersByTime(300));expect(document.querySelector('canvas')).toBeNull();
 fireEvent.click(screen.getByLabelText('Play preview of Clip'));fireEvent.click(screen.getByLabelText('Play preview of Other'));
 expect(document.querySelectorAll('canvas')).toHaveLength(2);
 act(()=>vi.advanceTimersByTime(15000));
 expect(screen.queryByLabelText('Retry preview of Other')).toBeNull();
 act(()=>vi.advanceTimersByTime(68000));expect(screen.getByLabelText('Retry preview of Other')).toBeTruthy()
});
it('opens the editor from the poster and keeps action buttons outside the link',()=>{
 mount();
 const link=screen.getByRole('link',{name:'Open Clip'});
 expect(link.querySelector('.pulse-poster img')).toBeTruthy();
 expect(link.getAttribute('href')).toBe('/editor/clip');
 expect(link.querySelector('button')).toBeNull();
});
it('retries once after an image error and clears retries on exit',()=>{
 vi.useFakeTimers();const requests=[];
 vi.stubGlobal('Image',class{set src(v){requests.push(this)}removeAttribute(){}});
 mount();fireEvent.click(screen.getByLabelText('Play preview of Clip'));
 act(()=>{requests[0].onerror();vi.advanceTimersByTime(2200)});
 expect(requests).toHaveLength(2);
 act(()=>requests[1].onerror());
 fireEvent.click(screen.getByText('Retry preview'));
 act(()=>requests[2].onerror());
 fireEvent.click(screen.getByLabelText('Cancel preview of Clip'));
 act(()=>vi.advanceTimersByTime(15000));
 expect(requests).toHaveLength(3);
});
it('requests compact sheets on memory-constrained browsers',()=>{
 const previous=Object.getOwnPropertyDescriptor(navigator,'deviceMemory');
 Object.defineProperty(navigator,'deviceMemory',{configurable:true,value:4});
 let src='';
 vi.stubGlobal('Image',class{set src(v){src=v}removeAttribute(){}});
 try{
  mount();fireEvent.click(screen.getByLabelText('Play preview of Clip'));
  expect(new URL(src).searchParams.get('size')).toBe('compact');
 }finally{
  if(previous)Object.defineProperty(navigator,'deviceMemory',previous);
  else delete navigator.deviceMemory;
 }
});
