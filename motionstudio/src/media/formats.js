// One place for "what can the user pick": anything comes in, a browser-safe file comes out.
// HEIC needs:  npm i heic-to
import { VIDEO_EXT } from '../audio/extract';
import { isPhone } from './device';

const IMAGE_EXT = ['jpg', 'jpeg', 'jfif', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'svg', 'ico', 'dng'];
export const IMAGE_ACCEPT = ['image/*', ...IMAGE_EXT.map(e => '.' + e)].join(',');
export const VIDEO_ACCEPT = ['video/*', ...VIDEO_EXT.map(e => '.' + e)].join(',');

const ext = (f) => (String(f?.name ?? '').split('.').pop() || '').toLowerCase();
/** iOS / Android often give HEIC an empty MIME type, so the extension counts too. */
export const isImageFile = (f) => !!f && (String(f.type).startsWith('image/') || IMAGE_EXT.includes(ext(f)));

const SAFE = /^image\/(jpeg|png|webp)$/;
const MAX_SIDE = isPhone ? 2560 : 4096; // a phone tab is killed if it keeps several full-size (12-48 MP) photos in memory
const MIME = { svg: 'image/svg+xml' };

async function viaImgTag(file) {
    const typed = !file.type && MIME[ext(file)] ? new Blob([file], { type: MIME[ext(file)] }) : file;
    const url = URL.createObjectURL(typed);
    try { const img = new Image(); img.src = url; await img.decode(); return img; }
    finally { URL.revokeObjectURL(url); }
}

async function decode(file) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* next */ }
    try { return await viaImgTag(file); } catch { /* next */ }
    if (/hei[cf]/i.test(`${file.type} ${ext(file)}`)) { // Chrome, Firefox, older Safari
        const { heicTo } = await import('heic-to');
        return createImageBitmap(await heicTo({ blob: file, type: 'image/jpeg', quality: 0.92 }));
    }
    if (/tiff?/i.test(file.type)||['tif','tiff'].includes(ext(file))) {
        if(file.size>40*1024*1024)throw Error('TIFF exceeds the 40 MB conversion limit.');
        const {default:UTIF}=await import('utif');
        const bytes=await file.arrayBuffer(), page=UTIF.decode(bytes)[0];
        const w=Number(page?.t256?.[0]),h=Number(page?.t257?.[0]);
        if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>(isPhone?12000000:24000000)||Math.max(w,h)>16384)throw Error('Unsupported or oversized TIFF page.');
        UTIF.decodeImage(bytes,page);
        return createImageBitmap(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(page)),w,h));
    }
    throw new Error('This picture could not be decoded. Convert to JPEG, PNG or WebP and retry.');
}

async function shrinkLarge(file) {
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { return file; }
    const k = MAX_SIDE / Math.max(bmp.width, bmp.height);
    if (k >= 1) { bmp.close(); return file; }
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const blob = await new Promise(res => c.toBlob(res, file.type, 0.92));
    c.width = c.height = 0; // iOS frees canvas memory only this way
    if (!blob) throw new Error('Could not resize that picture.');
    return new File([blob], file.name ?? 'photo', { type: blob.type });
}

/** JPG/PNG/WebP pass through (phones shrink very large ones). Everything else becomes JPEG (photos) or PNG (may be transparent). */
export async function toUsableImage(file) {
    if (SAFE.test(file.type)) return isPhone ? shrinkLarge(file) : file;
    const src = await decode(file);
    const w = src.naturalWidth || src.width || 1024, h = src.naturalHeight || src.height || 1024;
    const k = Math.min(1, MAX_SIDE / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    src.close?.();
    const opaque = /hei[cf]|tiff?|bmp|dng/i.test(`${file.type} ${ext(file)}`);
    const type = opaque ? 'image/jpeg' : 'image/png';
    const blob = await new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Could not convert that picture.'))), type, 0.92));
    c.width = c.height = 0;
    return new File([blob], `${String(file.name ?? 'photo').replace(/\.[^.]+$/, '')}.${opaque ? 'jpg' : 'png'}`, { type });
}

