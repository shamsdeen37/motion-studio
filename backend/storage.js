// File storage for the music library, behind one small interface so the provider can change without touching routes or the database.
//   STORAGE=cloudinary   (default when CLOUDINARY_CLOUD_NAME is set)  no extra npm package; audio is stored by Cloudinary as a "video" resource
//   STORAGE=s3           any S3-compatible bucket (Cloudflare R2, Backblaze B2, AWS S3, ...); needs: npm i @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
// Both work the same way: sign() gives the browser what it needs to upload straight to the provider (never through this server),
// then verify() checks the upload really happened and returns its public URL and size. The URL is stored with each track, so
// switching provider later does not break tracks that were uploaded earlier.
import crypto from 'node:crypto';

const env = process.env;
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
export const MAX_BYTES = 25 * 1024 * 1024;
export const MIME_EXT = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/ogg': 'ogg', 'audio/webm': 'weba' };
const EXT_MIME = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', weba: 'audio/webm', webm: 'audio/webm' };
const newId = () => crypto.randomUUID();
const checkUpload = ({ mime, size }) => {
    if (!MIME_EXT[mime]) throw bad(`Unsupported type "${mime}". Use MP3, M4A/AAC, WAV, OGG or WEBM.`);
    if (!(size > 0 && size <= MAX_BYTES)) throw bad(`File must be between 1 byte and ${MAX_BYTES / 1048576} MB.`);
};

// ---------------------------------------------------------------- Cloudinary
function cloudinary() {
    const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = env;
    return {
        name: 'cloudinary', ready: !!(cloud && key && secret),
        validRef: (r) => /^audio\/[0-9a-f-]{36}$/.test(r),
        /** Signed browser upload: POST multipart to `url` with `fields` plus the file in field `fileField`. */
        async sign(info) {
            checkUpload(info);
            const ref = `audio/${newId()}`, timestamp = Math.floor(Date.now() / 1000);
            const signature = crypto.createHash('sha1').update(`public_id=${ref}&timestamp=${timestamp}${secret}`).digest('hex'); // params sorted by name, then the secret
            return { provider: 'cloudinary', method: 'POST', url: `https://api.cloudinary.com/v1_1/${cloud}/video/upload`, fields: { api_key: key, timestamp: String(timestamp), public_id: ref, signature }, fileField: 'file', ref };
        },
        /** Asks Cloudinary (Admin API) about the uploaded asset. Cloudinary's own answer is trusted, not the browser's. */
        async verify(ref) {
            const r = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/resources/video/upload/${encodeURI(ref)}`, { headers: { Authorization: 'Basic ' + Buffer.from(`${key}:${secret}`).toString('base64') } });
            if (r.status === 404) throw bad('That file was not found in storage. Upload it first.', 422);
            if (!r.ok) throw bad(`Storage check failed (${r.status}).`, 502);
            const a = await r.json(), mime = EXT_MIME[String(a.format ?? '').toLowerCase()];
            if (!mime) throw bad(`The stored file has an unsupported format "${a.format}".`, 422);
            return { url: a.secure_url, size: a.bytes, mime, duration: Number.isFinite(a.duration) ? a.duration : null };
        },
    };
}

// ---------------------------------------------------------------- S3-compatible (R2, B2, AWS...)
let sdkP = null;
const sdk = () => (sdkP ??= Promise.all([import('@aws-sdk/client-s3'), import('@aws-sdk/s3-request-presigner')])
    .then(([c, p]) => ({ ...c, getSignedUrl: p.getSignedUrl }))
    .catch(() => { sdkP = null; throw bad('S3 storage needs: npm i @aws-sdk/client-s3 @aws-sdk/s3-request-presigner', 503); }));
let client = null;
const s3client = async () => { const { S3Client } = await sdk(); return (client ??= new S3Client({ region: env.S3_REGION || 'auto', endpoint: env.S3_ENDPOINT || undefined, forcePathStyle: !!env.S3_FORCE_PATH_STYLE, credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY } })); };
function s3() {
    const { S3_BUCKET: bucket, S3_PUBLIC_URL: pubUrl } = env;
    return {
        name: 's3', ready: !!(bucket && pubUrl && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY),
        validRef: (r) => /^audio\/[0-9a-f-]{36}\.[a-z0-9]{2,4}$/.test(r),
        async sign(info) {
            checkUpload(info);
            const { PutObjectCommand, getSignedUrl } = await sdk(), ref = `audio/${newId()}.${MIME_EXT[info.mime]}`;
            return { provider: 's3', method: 'PUT', url: await getSignedUrl(await s3client(), new PutObjectCommand({ Bucket: bucket, Key: ref, ContentType: info.mime, ContentLength: info.size }), { expiresIn: 600 }), headers: { 'Content-Type': info.mime }, ref };
        },
        async verify(ref) {
            const { HeadObjectCommand } = await sdk();
            let h; try { h = await (await s3client()).send(new HeadObjectCommand({ Bucket: bucket, Key: ref })); } catch { throw bad('That file was not found in storage. Upload it first.', 422); }
            if (!MIME_EXT[h.ContentType]) throw bad('The stored file has an unsupported type.', 422);
            return { url: `${pubUrl.replace(/\/$/, '')}/${ref}`, size: h.ContentLength, mime: h.ContentType, duration: null };
        },
    };
}

const which = (env.STORAGE ?? (env.CLOUDINARY_CLOUD_NAME ? 'cloudinary' : env.S3_BUCKET ? 's3' : '')).toLowerCase();
export const storage = which === 's3' ? s3() : which === 'cloudinary' ? cloudinary() : { name: 'none', ready: false, validRef: () => false, sign: async () => { throw bad('File storage is not set up. Set the CLOUDINARY_* (or S3_*) variables, see .env.example.', 503); }, verify: async () => { throw bad('File storage is not set up.', 503); } };
