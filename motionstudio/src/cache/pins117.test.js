import {it,expect,vi} from 'vitest';
import {pinSheet,readSheet,pinned,syncSheets,previewURL,forgetSheet} from './previewSheets';
it('device pins outlive the rolling cache but never bypass a revision check',async()=>{
 const rows=new Map();
 const db={transaction(){
  const store={
   index:()=>({openKeyCursor:()=>({}),getAllKeys:()=>({result:[...rows.keys()]})}),
   get:k=>({result:rows.get(k)}),
   put:(row,k)=>{rows.set(k,row);return {result:k}},
   delete:k=>{rows.delete(k);return {}}
  };
  const tx={objectStore:()=>store};queueMicrotask(()=>tx.oncomplete());return tx;
 }};
 vi.stubGlobal('indexedDB',{open(){const r={result:db};queueMicrotask(()=>r.onsuccess());return r}});
 const api='https://example.org/api',t={id:'dawn',status:'approved',v:10};
 const url=previewURL(api,t,false);
 const sync=()=>syncSheets(api,{items:[t],checkedAt:Date.now()},300000);
 const jpeg=new Blob(['fixture'],{type:'image/jpeg'});
 try{
  sync();rows.set(url,{saved:Date.now(),jpeg});
  await pinSheet(url);expect(await pinned(url)).toBe(true);
  vi.spyOn(Date,'now').mockReturnValue(Date.now()+30*86400000);sync();
  expect(await readSheet(url)).toBe(jpeg);
  t.v++;sync();
  expect(await readSheet(url)).toBeUndefined();
  await expect(pinSheet(url)).rejects.toThrow(/Refresh/);
  await forgetSheet(url);expect(await pinned(url)).toBe(false);
 }finally{vi.restoreAllMocks();vi.unstubAllGlobals()}
});
