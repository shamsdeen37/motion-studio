// Time stretch without changing pitch (WSOLA). speed 2 = half as long, same pitch.
export function stretch(channels, sampleRate, speed) {
    const len = channels[0].length, hop = Math.round(sampleRate * 0.02), size = hop * 2, seek = Math.round(sampleRate * 0.01);
    const outLen = Math.max(1, Math.round(len / speed)), out = channels.map(() => new Float32Array(outLen));
    const win = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
    const guide = channels[0];
    let prev = 0;
    for (let n = 0, o = 0; o < outLen; n++, o += hop) {
        const target = Math.round(n * hop * speed);
        let best = target;
        if (n) { // pick the slice that best continues the previous one, so waves line up
            const next = prev + hop;
            let top = -Infinity;
            for (let at = Math.max(0, target - seek); at <= target + seek; at += 4) {
                let c = 0, energy = 1e-9;
                for (let i = 0; i < hop; i += 4) { const v = guide[at + i] || 0; c += v * (guide[next + i] || 0); energy += v * v; }
                const score = c / Math.sqrt(energy);
                if (score > top) { top = score; best = at; }
            }
        }
        for (let c = 0; c < channels.length; c++) {
            const src = channels[c], dst = out[c];
            for (let i = 0; i < size && o + i < outLen; i++) dst[o + i] += (src[best + i] || 0) * (!n && i < hop ? 1 : win[i]);
        }
        prev = best;
    }
    return out;
}

const cache = new WeakMap();
export function stretched(ctx, buffer, speed) {
    if (Math.abs(speed - 1) < 0.001) return buffer;
    let made = cache.get(buffer);
    if (!made) cache.set(buffer, made = new Map());
    const key = speed.toFixed(3);
    let out = made.get(key);
    if (!out) {
        const data = stretch(Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)), buffer.sampleRate, speed);
        out = ctx.createBuffer(data.length, data[0].length, buffer.sampleRate);
        data.forEach((d, c) => out.getChannelData(c).set(d));
        if (made.size >= 4) made.delete(made.keys().next().value); // dragging the slider must not pile up copies
        made.set(key, out);
    }
    return out;
}
