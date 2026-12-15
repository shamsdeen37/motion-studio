import { describe, expect, it } from 'vitest';
import { bufferToWav, isAudioFile, isMediaFile, isVideoFile, MEDIA_ACCEPT } from './extract';

const fakeBuffer = (n = 4, sr = 8000) => ({ numberOfChannels: 2, length: n, sampleRate: sr, getChannelData: (c) => Float32Array.from({ length: n }, (_, i) => (c ? -1 : 1) * (i / n)) });
describe('file detection (browsers often give mkv/flac an empty MIME type)', () => {
    it('knows video by extension', () => { for (const n of ['a.mkv', 'a.AVI', 'a.3gp', 'a.wmv', 'a.mov']) expect(isVideoFile({ name: n, type: '' })).toBe(true); });
    it('knows audio by extension', () => { for (const n of ['a.flac', 'a.wma', 'a.amr', 'a.opus', 'a.m4a']) expect(isAudioFile({ name: n, type: '' })).toBe(true); });
    it('rejects other files', () => expect(isMediaFile({ name: 'photo.jpg', type: 'image/jpeg' })).toBe(false));
    it('accept string lists generic and specific types', () => { expect(MEDIA_ACCEPT).toContain('audio/*'); expect(MEDIA_ACCEPT).toContain('video/*'); expect(MEDIA_ACCEPT).toContain('.mkv'); });
});
describe('bufferToWav', () => {
    it('writes a valid 16-bit stereo PCM header and size', async () => {
        const b = bufferToWav(fakeBuffer()), v = new DataView(await b.arrayBuffer());
        expect(b.size).toBe(44 + 4 * 2 * 2);
        expect(String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3))).toBe('RIFF');
        expect(v.getUint16(22, true)).toBe(2); expect(v.getUint32(24, true)).toBe(8000); expect(v.getUint16(34, true)).toBe(16);
    });
    it('clips instead of wrapping', async () => {
        const buf = fakeBuffer(1); buf.getChannelData = () => Float32Array.of(3);
        expect(new DataView(await bufferToWav(buf).arrayBuffer()).getInt16(44, true)).toBe(32767);
    });
});
