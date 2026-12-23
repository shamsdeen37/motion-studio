/** Speech to timed text, in the browser. Nothing is uploaded. */
let worker = null;

async function mono16k(buffer) {
    const ctx = new OfflineAudioContext(1, Math.ceil(buffer.duration * 16000), 16000), src = ctx.createBufferSource();
    src.buffer = buffer; src.connect(ctx.destination); src.start();
    return (await ctx.startRendering()).getChannelData(0);
}

export async function transcribe(buffer, { language, model }, onStatus) {
    const audio = await mono16k(buffer);
    worker ??= new Worker(new URL('./captionWorker.js', import.meta.url), { type: 'module' });
    return new Promise((res, rej) => {
        const fail = (msg) => { worker.terminate(); worker = null; rej(new Error(msg)); };
        worker.onerror = (e) => fail(e.message || 'Captions could not start.');
        worker.onmessage = ({ data }) => { if (data.status) onStatus(data.status); else if (data.error) fail(data.error); else res(data.chunks); };
        worker.postMessage({ audio, language, model });
    });
}

/** Maps times inside the sound file to the timeline, and breaks long sentences into short lines. */
export function toLines(chunks, clip, maxWords = 5) {
    const speed = clip.speed || 1, offset = clip.offset ?? 0, at = (t) => clip.start + (t - offset) / speed, lines = [];
    for (const { text, timestamp: [a, b] } of chunks) {
        const words = text.trim().split(/\s+/).filter(Boolean), end = b ?? a + 2;
        for (let i = 0; i < words.length; i += maxWords) {
            const part = words.slice(i, i + maxWords);
            const s = Math.max(clip.start, at(a + ((end - a) * i) / words.length)), e = Math.min(clip.end, at(a + ((end - a) * (i + part.length)) / words.length));
            if (e - s > 0.1) lines.push({ text: part.join(' '), start: +s.toFixed(3), end: +e.toFixed(3) });
        }
    }
    return lines;
}
