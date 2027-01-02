// @vitest-environment jsdom
import {it,expect,vi,afterEach} from 'vitest';
import {startWebAnalytics,optOutKey} from './cloudflareWeb';
const scripts=()=>document.querySelectorAll('script[data-cf-beacon]');
function visit(path='/',origin='https://editminute.com'){
 vi.stubGlobal('location',{origin,pathname:path});
 startWebAnalytics();
}
afterEach(()=>{
 scripts().forEach(s=>s.remove());
 vi.unstubAllGlobals();vi.restoreAllMocks();sessionStorage.clear();localStorage.clear();
});
it('loads one public module without enabling EditMinute identifiers',()=>{
 visit();visit();
 expect(scripts()).toHaveLength(1);
 const s=scripts()[0];
 expect(s.src).toBe('https://static.cloudflareinsights.com/beacon.min.js');
 expect(s.type).toBe('module');
 expect(JSON.parse(s.dataset.cfBeacon)).toEqual({token:'f94eece5250145bb9c77d346a69324e7',spa:false});
 expect(localStorage.length).toBe(0);
});
it('allows public template landings',()=>{visit('/reels/t-hello_123/');expect(scripts()).toHaveLength(1)});
it('skips staff, private routes, staging and opt-outs',()=>{
 for(const path of ['/admin','/creator','/editor/t1','/photo/private','/studio/private','/privacy','/unknown'])visit(path);
 visit('/','https://example.org');
 sessionStorage.setItem('ms_admin_token','test');visit();sessionStorage.clear();
 localStorage.setItem(optOutKey,'yes');visit();localStorage.clear();
 vi.stubGlobal('navigator',{globalPrivacyControl:true});visit();
 vi.stubGlobal('navigator',{doNotTrack:'1'});visit();
 expect(scripts()).toHaveLength(0);
});
it('skips when storage is blocked',()=>{
 vi.spyOn(Storage.prototype,'getItem').mockImplementation(()=>{throw Error('blocked')});
 visit();expect(scripts()).toHaveLength(0);
});
