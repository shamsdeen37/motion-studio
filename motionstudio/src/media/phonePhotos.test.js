import {it,expect} from 'vitest';
import {identifyPhoto,stillType,classifyMedia} from './phonePhotos';

function box(major,compatible='heic'){
    return Uint8Array.from([0,0,0,20,...Buffer.from('ftyp'+major),0,0,0,0,...Buffer.from(compatible)]);
}
it('repairs a misleading JPEG label and keeps the file date and bytes',async()=>{
    const f=new File([box('heic')],'IMG.jpg',{type:'image/jpeg',lastModified:1234});
    const x=await identifyPhoto(f);
    expect(x.name).toBe('IMG.heic');
    expect(x.lastModified).toBe(1234);
    expect(await x.arrayBuffer()).toEqual(await f.arrayBuffer());
});
it('recognises generic and unlabelled photos in order',async()=>{
    const result=await classifyMedia([new File([box('mif1')],'a'),new File([Uint8Array.of(255,216,255)],'b.heic',{type:'image/heic'})]);
    expect(result.map(f=>f.type)).toEqual(['image/heic','image/jpeg']);
});
it('keeps QuickTime, MP4 and short headers out of HEIC conversion',()=>{
    for(const header of [box('qt  '),box('mp42'),box('heic').slice(0,12)]) expect(stillType(header)).toBe('');
});
it('distinguishes AVIF from HEIC',()=>{
    expect(stillType(box('mif1','avif'))).toBe('image/avif');
    expect(stillType(box('avif','mif1'))).toBe('image/avif');
});
