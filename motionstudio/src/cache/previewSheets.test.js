import {it,expect,afterEach,vi} from 'vitest';
import {previewURL,syncSheets,canReuse,readSheet,saveSheet} from './previewSheets';
const api='https://example.invalid/api',t={id:'item',v:2,status:'approved'};
const url=previewURL(api,t,true);
const sync=items=>syncSheets(api,{items,checkedAt:Date.now()},300000);
afterEach(()=>{syncSheets();vi.useRealTimers()});
it('binds replay to a current approved catalog, API, format and revision',()=>{
 vi.useFakeTimers();
 sync([t]);
 expect(canReuse(url)).toBe(true);
 expect(canReuse(previewURL(api,t,false))).toBe(true);
 expect(canReuse(url.replace('rev=2','rev=1'))).toBe(false);
 expect(canReuse(url.replace('example','other'))).toBe(false);
 vi.advanceTimersByTime(300001);
 expect(canReuse(url)).toBe(false);
 for(const items of [[],[{...t,v:3}],[{...t,status:'draft'}]]){
  sync(items);expect(canReuse(url)).toBe(false);
 }
 syncSheets(api,{items:[t],checkedAt:Date.now(),stale:true},300000);
 expect(canReuse(url)).toBe(false);
});
it('skips oversized and non-JPEG writes and tolerates unavailable storage',async()=>{
 sync([t]);
 expect(saveSheet(url,{size:900001,type:'image/jpeg'})).toBeUndefined();
 expect(saveSheet(url,{size:100,type:'text/html'})).toBeUndefined();
 await saveSheet(url,{size:100,type:'image/jpeg'});
 expect(await readSheet(url)).toBeUndefined();
});
