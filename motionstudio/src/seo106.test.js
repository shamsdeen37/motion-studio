import {it,expect,vi} from 'vitest';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {published,writeCatalog} from '../catalogBuild.mjs';
import {publicCatalog,detail,collection,crumbs,normalizePath} from './catalogPages.mjs';

const site='https://editminute.com';
const template={name:'தமிழ் & Light',id:'dance_1',lang:'ta',category:'dance',duration:8.5,width:720,height:1280,requiredImages:4,status:'approved'};
const manifest={items:[template,{...template,id:'two',name:'Stage'},...['draft','review',undefined].map((status,i)=>({...template,status,id:'hidden'+i}))]};
it('creates a directory, category and two approved pages',()=>{
 const pages=publicCatalog(manifest);
 expect([...pages.keys()]).toEqual(['/reels/',collection('dance'),detail('dance_1'),detail('two')]);
 expect(pages.get(detail('dance_1')).list.map(t=>t.id)).toEqual(['two']);
 expect(pages.get(detail('dance_1')).description).toContain('Tamil · Portrait · 8.5 sec · 4 media slots');
 expect(normalizePath('/reels/t-two/index.html')).toBe(detail('two'));
 expect(crumbs(pages.get(detail('two')),site).itemListElement.at(-1).item).toBe(site+detail('two'));
});
it('keeps invalid paths, markup, signed thumbnails and private bodies out of static files',()=>{
 const out=mkdtempSync(join(tmpdir(),'em106-'));
 try{
  const paths=writeCatalog({site,out,shell:'<title>old</title><meta name="description" content=""><div id="root"></div>',
   manifest:{items:[{...template,name:'</script><script>bad()</script> $&',body:'PRIVATE_BODY',thumb:'https://example.com/a.jpg?token=PRIVATE_URL'}, {...template,id:'../bad'}]}});
  expect(paths.length).toBe(3);
  const html=readFileSync(join(out,'reels/t-dance_1/index.html'),'utf8');
  expect(html).toContain('rel="canonical" href="https://editminute.com/reels/t-dance_1/"');
  expect(html).toContain('/editor/dance_1');
  expect(html).not.toMatch(/PRIVATE_|<script>bad|<title>old/);
  expect(JSON.parse(html.match(/id="em-crumbs">(.+?)<\/script>/)[1])['@type']).toBe('BreadcrumbList');
 }finally{rmSync(out,{recursive:true,force:true})}
});
it('requests only the public listing and retries one transient failure',async()=>{
 const request=vi.fn().mockRejectedValueOnce(Error('timeout')).mockResolvedValue({ok:true,json:async()=>({items:[template]})});
 expect((await published(site+'/api/',request)).items).toEqual([template]);
 expect(request).toHaveBeenCalledTimes(2);
 for(const [url,options] of request.mock.calls){
  expect(url.href).toBe(site+'/api/templates/manifest');
  expect(options.redirect).toBe('error');
 }
});
it('stops an incomplete release on malformed catalog data',async()=>{
 await expect(published(site+'/api',async()=>({ok:true,json:async()=>({items:[{id:'x'}]})}))).rejects.toThrow('Cannot refresh');
 expect(await published('')).toEqual({items:[]});
});
