import {vi,it,expect,afterEach} from 'vitest';
import {edgeURL,previewResponse} from './edgePreview';
const edge='https://editminute-edge.example.workers.dev',url='https://api.editminute.com/api/templates/one/preview.jpg?rev=2&v=45&size=compact';
afterEach(()=>vi.unstubAllGlobals());
it('routes only current versioned sheets, never project or admin requests',()=>{
 expect(edgeURL(url,edge)).toBe(edge+'/p/one/small/45.jpg');
 expect(edgeURL(url.replace('&size=compact',''),edge)).toBe(edge+'/p/one/full/45.jpg');
 expect(edgeURL(url,'https://other.example')).toBeUndefined();
 expect(edgeURL(url.replace('/templates','/admin/templates'),edge)).toBeUndefined();
});
it('uses a matching sheet and falls back for missing or wrong revisions',async()=>{
 vi.stubGlobal('location',{origin:'https://editminute.com'});
 const headers={'Content-Type':'image/jpeg','X-Preview-Revision':'45'};
 const send=vi.fn().mockResolvedValueOnce(new Response('sheet',{headers})).mockResolvedValueOnce(new Response(null,{status:404})).mockResolvedValueOnce(new Response('origin')).mockResolvedValueOnce(new Response('stale',{headers:{...headers,'X-Preview-Revision':'44'}})).mockResolvedValueOnce(new Response('origin'));
 vi.stubGlobal('fetch',send);
 for(const value of ['sheet','origin','origin'])expect(await (await previewResponse(url,{},edge)).text()).toBe(value);
 expect(send).toHaveBeenCalledTimes(5);
});
it('avoids hitting Render for a background miss',async()=>{
 vi.spyOn(Date,'now').mockReturnValue(Date.now()+90000);
 vi.stubGlobal('location',{origin:'https://editminute.com'});
 const send=vi.fn().mockResolvedValue(new Response(null,{status:404}));
 vi.stubGlobal('fetch',send);
 const r=await previewResponse(url,{},edge,()=>false);
 expect(r.status).toBe(503);
 vi.restoreAllMocks();expect(send).toHaveBeenCalledOnce();expect(send.mock.calls.every(([u])=>u.startsWith(edge+'/'))).toBe(true);
});
