// @vitest-environment jsdom
import {it,expect,afterEach,vi} from 'vitest';
import {setSession,clearSession,call,draftListKey,hasToken,readAdmin,rememberAdmin} from './pages/adminApi';
import {isPublicAsset} from '../publicAssets.mjs';
import {report} from './reports';
import {setDraftBody} from './templates/catalog';
vi.mock('./templates/apiConfig',()=>({API:'https://api.example.invalid/api'}));
const login=id=>setSession({token:'test-'+id,user:{id}});
afterEach(()=>{clearSession();sessionStorage.clear();localStorage.clear();vi.unstubAllGlobals()});
it('isolates drafts across logins and preserves the first account list',()=>{
 login(1);sessionStorage.setItem(draftListKey(),'one');rememberAdmin({tab:'admin'});
 setDraftBody('draft-x',{name:'preview'});
 localStorage.setItem('project','untouched');
 clearSession();
 expect(draftListKey()).toBeNull();
 expect(sessionStorage.getItem('ms_draft:draft-x')).toBeNull();
 expect(readAdmin()).toBeNull();
 login(2);expect(sessionStorage.getItem(draftListKey())).toBeNull();
 clearSession();login(1);
 expect(sessionStorage.getItem(draftListKey())).toBe('one');
 expect(localStorage.getItem('project')).toBe('untouched');
});
it('ignores successful responses from a former account',async()=>{
 login(1);vi.stubGlobal('fetch',async()=>{login(2);return new Response('{}',{status:200})});
 await expect(call('/admin/me')).rejects.toMatchObject({status:409});
 expect(hasToken()).toBe(true);
});
it('clears an expired session and its cached dashboard',async()=>{
 login(1);rememberAdmin({tab:'library'});
 vi.stubGlobal('fetch',async()=>new Response('{}',{status:401}));
 await expect(call('/admin/me')).rejects.toMatchObject({status:401});
 expect(hasToken()).toBe(false);expect(readAdmin()).toBeNull();
});
it('copies only approved static assets',()=>{
 for(const name of ['brand/sample4.jpg','brand/subject0.png','favicon.ico','_headers','notices.txt'])expect(isPublicAsset(name)).toBe(true);
 for(const name of ['.env','notes.txt','templates/draft.json','private.png','brand/extra.jpg','brand/hero.webp','backup.zip','src/main.js'])expect(isPublicAsset(name)).toBe(false);
});
it('sends optional diagnostic categories only with consent',()=>{
 const fetch=vi.fn().mockResolvedValue({ok:true});vi.stubGlobal('fetch',fetch);
 report('runtime');expect(fetch).not.toHaveBeenCalled();
 localStorage.setItem('ms_diagnostics','on');report('runtime');expect(fetch).toHaveBeenCalledTimes(1);
 localStorage.setItem('ms_diagnostics','off');report('save');expect(fetch).toHaveBeenCalledTimes(1);
});
