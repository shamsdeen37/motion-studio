import {describe,it,expect,vi,afterEach} from 'vitest';
import {resolveTemplateAPI} from '../apiConfig';
import {catalogErrorText,loadManifest,retryCatalog} from '../catalog';
afterEach(()=>{vi.unstubAllGlobals();retryCatalog()});
describe('catalog connections',()=>{
 it('supplies only an intentional local development default',()=>{
   expect(resolveTemplateAPI('',{dev:true,host:'localhost',mode:'development'})).toBe('http://127.0.0.1:8787/api');
   expect(resolveTemplateAPI('',{dev:true,host:'10.0.0.2',mode:'development'})).toBe('');
   expect(resolveTemplateAPI('',{dev:true,host:'localhost',mode:'test'})).toBe('');
   expect(resolveTemplateAPI('',{dev:false,host:'localhost'})).toBe('');
 });
 it('normalises root API URLs and preserves a custom API path',()=>{
   expect(resolveTemplateAPI('https://api.example.com/')).toBe('https://api.example.com/api');
   expect(resolveTemplateAPI('http://127.0.0.1:8787/api/',{dev:true})).toBe('http://127.0.0.1:8787/api');
   expect(resolveTemplateAPI('https://api.example.com/v2/')).toBe('https://api.example.com/v2');
 });
 it('rejects unsafe or incomplete hosted API settings',()=>{
   for(const url of ['javascript:alert(1)','https://name:pass@example.com','https://api.example.com?token=secret','http://example.com','not a url'])expect(resolveTemplateAPI(url)).toBe('');
 });
 it('returns actionable, non-secret connection messages',()=>{
   expect(catalogErrorText({status:403})).toMatch(/CORS/);
   expect(catalogErrorText({code:'timeout'})).toMatch(/longer/);
   expect(catalogErrorText({status:429})).toMatch(/Wait/);
 });
 it('handles invalid metadata and permits an explicit retry',async()=>{
   const fetcher=vi.fn().mockResolvedValueOnce({ok:true,json:async()=>({wrong:true})}).mockResolvedValueOnce({ok:true,json:async()=>({items:[{id:'real_1',name:'Reel',tags:null,added:null}],taxonomy:null,version:1})});
   vi.stubGlobal('fetch',fetcher);retryCatalog();
   await expect(loadManifest()).rejects.toMatchObject({code:'response'});
   retryCatalog();
   const m=await loadManifest();
   expect(m.items[0]).toMatchObject({id:'real_1',name:'Reel',tags:[],added:''});expect(m.taxonomy.categories).toEqual([]);expect(fetcher).toHaveBeenCalledTimes(2);
 });
});
