// One place for "what can the user pick": anything comes in, a browser-safe file comes out.
import { identifyPhoto, photoAdvice } from './phonePhotos';
import { VIDEO_EXT } from '../audio/extract';
import { isPhone } from './device';

const IMAGE_EXT = ['jpg', 'jpeg', 'jfif', 'jpe', 'png', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'hif', 'heics', 'heifs', 'tif', 'tiff', 'svg', 'ico', 'dng'];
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
    if (/hei[cf]|\bhif\b/i.test(`${file.type} ${ext(file)}`)) {
        // Decode once and scale before JPEG encoding. Avoid a full-size JPEG round trip.
        let timer;
        let expired = false;
        try {
            const convert = import('heic-to/csp').then(({heicTo}) =>
                heicTo({blob:file, type:'bitmap'})).then(bitmap => {
                    if (expired) bitmap.close();
                    return bitmap;
                });
            return await Promise.race([convert, new Promise((_, reject) => {
                timer = setTimeout(() => { expired = true; reject(Error('Timeout')); }, 60000);
            })]);
        } catch {
            throw Error('Could not convert this HEIC or HEIF photo. ' + photoAdvice);
        } finally { clearTimeout(timer); }
    }
    if (/tiff?/i.test(file.type)||['tif','tiff'].includes(ext(file))) {

        const {default:UTIF}=await import('utif');
        const bytes=await file.arrayBuffer(), page=UTIF.decode(bytes)[0];
        const w=Number(page?.t256?.[0]),h=Number(page?.t257?.[0]);
        if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>(isPhone?12000000:24000000)||Math.max(w,h)>16384)throw Error('Unsupported or oversized TIFF page.');
        UTIF.decodeImage(bytes,page);
        return createImageBitmap(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(page)),w,h));
    }
    throw new Error('This picture could not be decoded. Convert to JPEG, PNG or WebP and retry.');
}

// Validate even pass-through images before saving them to a project.
export function photoLimit(count, mobile = isPhone) {
    if (!mobile || count <= 1) return MAX_SIDE;
    // Budget the decoded pixels across all the slots, including cutout layers.
    return Math.min(1920, Math.floor(Math.sqrt(18000000 / count)));
}
export async function toUsableImage(file, limit = MAX_SIDE) {
    if (!file?.size) throw Error('Choose a non-empty picture.');
    file = await identifyPhoto(file);
    if (/tiff?/i.test(file.type) || ['tif','tiff'].includes(ext(file))) {
        if (file.size > 40*1024*1024) throw Error('TIFF exceeds the 40 MB conversion limit.');
    }
    const src = await decode(file);
    let canvas;
    try {
        const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
        if (!(w > 0 && h > 0)) throw Error('Invalid image dimensions.');
        const k = Math.min(1, (Number.isFinite(limit) && limit > 0 ? limit : MAX_SIDE) / Math.max(w, h));
        if (k === 1 && SAFE.test(file.type)) return file;
        canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * k));
        canvas.height = Math.max(1, Math.round(h * k));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw Error('Insufficient memory. Try a smaller picture.');
        ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
        const type = SAFE.test(file.type) ? file.type :
            /hei[cf]|hif|dng/i.test(file.type + ' ' + ext(file)) ? 'image/jpeg' : 'image/png';
        const blob = await new Promise(resolve => canvas.toBlob(resolve, type, 0.92));
        if (!blob) throw Error('Could not convert that picture.');
        const suffix = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png';
        return new File([blob], String(file.name || 'photo').replace(/\.[^.]+$/, '') + '.' + suffix, {type: blob.type});
    } finally {
        src.close?.();
        if (canvas) canvas.width = canvas.height = 0;
    }
}
