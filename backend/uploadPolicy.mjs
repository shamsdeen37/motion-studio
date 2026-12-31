// Structural check for the MP3 bytes sent by MusicAdmin. No decoding or metadata extraction.
const high = [0,32,40,48,56,64,80,96,112,128,160,192,224,256,320];
const low = [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
export function isMp3(data) {
    if (!Buffer.isBuffer(data) || data.length < 8) return false;
    let pos = 0, end = data.length;
    if (data.toString('latin1',0,3) === 'ID3') {
        if (end < 10 || data[3] < 2 || data[3] > 4) return false;
        let size = 0;
        for (const byte of data.subarray(6,10)) {
            if (byte > 127) return false;
            size = size * 128 + byte;
        }
        pos = 10 + size;
        if (data[3] === 4 && (data[5] & 16)) {
            if (data.toString('latin1',pos,pos+3) !== '3DI') return false;
            pos += 10;
        }
    }
    if (end >= 128 && data.toString('latin1',end-128,end-125) === 'TAG') end -= 128;
    let frames = 0, sampleRate;
    while (pos < end) {
        if (data[pos] === 0) {
            while (pos < end && data[pos] === 0) pos++;
            break;
        }
        if (pos+4 > end || data[pos] !== 255) return false;
        const flags = data[pos+1], format = data[pos+2], version = (flags >> 3) & 3;
        if ((flags & 0xe6) !== 0xe2 || version === 1) return false;
        const bitrate = (version === 3 ? high : low)[format >> 4];
        const rate = [44100,48000,32000][(format >> 2) & 3] / (version === 3 ? 1 : version === 2 ? 2 : 4);
        if (!bitrate || !rate || (frames && rate !== sampleRate)) return false;
        sampleRate = rate;
        pos += Math.floor((version === 3 ? 144000 : 72000) * bitrate / rate) + ((format >> 1) & 1);
        frames++;
    }
    return frames >= 2 && pos === end;
}

// Limit concurrent database work while keeping validation results in input order.
export async function mapBatch(items, fn) {
    const results = [];
    for (let i=0; i<items.length; i+=3) {
        results.push(...await Promise.all(items.slice(i,i+3).map(fn)));
    }
    return results;
}
