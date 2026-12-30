// Read only the file type box. Do not classify a QuickTime movie as a photo.
const brands = new Set(['heic','heix','hevc','hevx','heim','heis','hevm','hevs','mif1','msf1']);
export function stillType(bytes) {
    if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
    if (bytes.length < 16) return '';
    const tag = pos => String.fromCharCode(...bytes.subarray(pos, pos + 4));
    if (tag(4) !== 'ftyp') return '';
    const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
    if (size < 16) return '';
    const major = tag(8);
    if (major === 'avif' || major === 'avis') return 'image/avif';
    if (!brands.has(major)) return '';
    for (let pos = 16; pos+4 <= Math.min(size,bytes.length); pos+=4) {
        if (['avif','avis'].includes(tag(pos))) return 'image/avif';
    }
    return 'image/heic';
}

const identified = new WeakMap();
export async function identifyPhoto(file) {
    if (!file?.slice || identified.has(file)) return identified.get(file) || file;
    try {
        const head = file.slice(0,128);
        const type = stillType(new Uint8Array(await head.arrayBuffer()));
        if (type && (type !== file.type || !/^image\//i.test(file.type))) {
            const ext = type.split('/')[1].replace('jpeg','jpg');
            const name = String(file.name || 'photo').replace(/\.[^.]+$/, '') + '.' + ext;
            const corrected = new File([file], name, {type, lastModified:file.lastModified});
            identified.set(corrected, corrected);
            identified.set(file, corrected);
            return corrected;
        }
        identified.set(file,file);
    } catch { /* Retain the browser's original file for native decode. */ }
    return file;
}

export async function classifyMedia(files) {
    const result = [];
    for (const file of files) result.push(await identifyPhoto(file));
    return result;
}
export const photoAdvice = 'Download the original from iCloud or try a JPEG copy. For Live Photos, choose the still image.';
