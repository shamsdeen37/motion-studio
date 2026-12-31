// @vitest-environment jsdom
import {it,expect,vi,afterEach,beforeEach} from 'vitest';
import {requestSheet,playingRequests} from './previewPool';
import {playSheet,warmCard,sheetURL} from './previewWarm';
vi.mock('../templates/apiConfig',()=>({API:'https://example.invalid/api'}));
let requests;
beforeEach(()=>{
 requests=[];
 vi.useFakeTimers();
 vi.stubGlobal('Image',class{
  naturalWidth=1152;naturalHeight=2048;
  set src(value){this.url=value;requests.push(this)}
  removeAttribute(){this.aborted=true}
 });
 vi.stubGlobal('IntersectionObserver',class{
  constructor(callback){this.callback=callback}
  observe(){this.callback([{isIntersecting:true}])}
  disconnect(){}
 });
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()});
it('reuses a preload when Play is pressed and delivers the frame to both cards',()=>{
 const item={id:'shared',v:1}, url=sheetURL(item), first=vi.fn(),second=vi.fn();
 const close=warmCard({},item);
 vi.advanceTimersByTime(750);
 expect(requests[0].fetchPriority).toBe('low');
 playSheet(url,first,vi.fn());playSheet(url,second,vi.fn());
 expect(playingRequests()).toBe(true);
 expect(requests[0].fetchPriority).toBe('high');
 expect(requests).toHaveLength(1);
 requests[0].onload();
 expect(first).toHaveBeenCalledOnce();expect(second).toHaveBeenCalledOnce();
 expect(playingRequests()).toBe(false);
 playSheet(url,first,vi.fn());expect(first).toHaveBeenCalledTimes(2);
 expect(requests).toHaveLength(1);
 close();vi.advanceTimersByTime(500);
});
it('does not cancel another card when one leaves the viewport',()=>{
 const a=vi.fn(),b=vi.fn();
 const leave=requestSheet('leave',a,vi.fn());
 requestSheet('leave',b,vi.fn());leave();
 expect(requests[0].aborted).toBeFalsy();requests[0].onload();
 expect(a).not.toHaveBeenCalled();expect(b).toHaveBeenCalledOnce();
});
it('cancels the last subscriber and permits a fresh request',()=>{
 requestSheet('aborted',vi.fn(),vi.fn())();
 expect(requests[0].aborted).toBe(true);
 requestSheet('aborted',vi.fn(),vi.fn())();
 expect(requests).toHaveLength(2);
});
it('invalid sheets and network errors are never cached',()=>{
 const fail=vi.fn(),start=()=>requestSheet('retry',vi.fn(),fail);
 start();requests[0].naturalWidth=19;requests[0].onload();
 start();requests[1].onerror();
 start();requests[2].onload();
 expect(fail).toHaveBeenCalledTimes(2);
});
it('defers speculative downloads while a user request is pending',()=>{
 const release=requestSheet('priority',vi.fn(),vi.fn());
 const close=warmCard({},{id:'after'});
 vi.advanceTimersByTime(900);expect(requests).toHaveLength(1);
 release();vi.advanceTimersByTime(900);expect(requests).toHaveLength(2);
 requests[1].onload();close();vi.advanceTimersByTime(500);
});
it('allows four players but starts deadlines only when a transfer begins',()=>{
 const fail=vi.fn(),ok=vi.fn();
 for(const id of ['one','two','three','four'])requestSheet(id,ok,fail);
 expect(requests).toHaveLength(2);
 vi.advanceTimersByTime(25000);
 requests[0].onload();requests[1].onload();
 expect(requests).toHaveLength(4);
 vi.advanceTimersByTime(20000);
 requests[2].onload();requests[3].onload();
 expect(ok).toHaveBeenCalledTimes(4);
 expect(fail).not.toHaveBeenCalled();
});
it('prioritizes play over warming and drops cancelled queued cards',()=>{
 for(const id of ['left','right'])requestSheet(id,vi.fn(),vi.fn());
 requestSheet('warm',vi.fn(),vi.fn(),'low');
 requestSheet('gone',vi.fn(),vi.fn())();
 requestSheet('chosen',vi.fn(),vi.fn());
 requests[0].onload();expect(requests[2].url).toBe('chosen');
 requests[1].onload();expect(requests[3].url).toBe('warm');
 requests[2].onload();requests[3].onload();
 expect(requests).toHaveLength(4);
});

it('warms visible cards before clipped neighbors and allows a 14s compact render',()=>{
 const node=left=>({getBoundingClientRect:()=>({left,right:left+90,top:10,bottom:150})});
 const closeA=warmCard(node(-500),{id:'clipped',v:1});
 const closeB=warmCard(node(50),{id:'visible',v:1});
 vi.advanceTimersByTime(14000);
 expect(requests).toHaveLength(1);
 expect(requests[0].url).toContain('/visible/');
 expect(requests[0].aborted).toBeFalsy();
 requests[0].onload();
 closeA();closeB();vi.advanceTimersByTime(500);
});
