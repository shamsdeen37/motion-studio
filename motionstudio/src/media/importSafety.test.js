import {it, expect, vi, afterEach} from 'vitest';
import {toUsableImage} from './formats';
import {call, KEY} from '../pages/adminApi';
import {loadAudio, saveAudio} from '../audio/store';
afterEach(() => vi.unstubAllGlobals());
const file = new File(['sample'], 'portrait.png', {type:'image/png'});
it('rejects empty pictures and oversized TIFF before decode', async () => {
    await expect(toUsableImage(new File([], 'x.jpg'))).rejects.toThrow(/non-empty/);
    await expect(toUsableImage({name:'photo.tiff', size:50e6})).rejects.toThrow(/40 MB/);
});
it('checks PNG dimensions and releases the bitmap without recompressing', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', async () => ({width:128, height:96, close}));
    expect(await toUsableImage(file)).toBe(file);
    expect(close).toHaveBeenCalledOnce();
});
it('rejects invalid dimensions and releases the bitmap', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', async () => ({width:0, height:96, close}));
    await expect(toUsableImage(file)).rejects.toThrow(/dimensions/);
    expect(close).toHaveBeenCalledOnce();
});
it('limits a panorama to canvas bounds without losing its narrow side', async () => {
    const canvas = {getContext:()=>({drawImage:vi.fn()}), toBlob:cb=>cb(file)};
    vi.stubGlobal('document',{createElement:()=>canvas});
    const drawImage = vi.fn();
    canvas.getContext = () => ({drawImage});
    vi.stubGlobal('createImageBitmap',async()=>({width:10000,height:1}));
    expect((await toUsableImage(file)).type).toBe('image/png');
    expect(drawImage.mock.calls[0].slice(1)).toEqual([0,0,4096,1]);
    expect(canvas.width).toBe(0);
});
it('keeps the new login if an old request returns 401', async () => {
    const store = new Map([[KEY,'old']]);
    vi.stubGlobal('sessionStorage',{getItem:k=>store.get(k),removeItem:k=>store.delete(k)});
    const fetch = vi.fn(async()=>{ store.set(KEY,'new'); return new Response('{}',{status:401}); });
    vi.stubGlobal('fetch',fetch);
    await expect(call('/admin')).rejects.toMatchObject({status:401});
    expect(fetch.mock.calls[0][1]).toMatchObject({redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
    expect(store.get(KEY)).toBe('new');
});
it('restores file metadata when IndexedDB only accepts bytes', async () => {
    const data = new Map();
    const db = {close(){},transaction(){
        const t = {objectStore:()=>({
            put(value,key){if(value instanceof Blob)throw Error('Unsupported'); data.set(key,value);},
            get:key=>({result:data.get(key)})
        })};
        queueMicrotask(()=>t.oncomplete?.());
        return t;
    }};
    vi.stubGlobal('indexedDB',{open(){const r={result:db};queueMicrotask(()=>r.onsuccess());return r;}});
    expect(await saveAudio('id',file)).toBe(true);
    const restored = await loadAudio('id');
    expect(restored.name).toBe(file.name);
    expect(restored.type).toBe(file.type);
    expect(await restored.text()).toBe('sample');
});
