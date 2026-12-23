/** Removes steady background noise (hiss, fan, hum) by spectral subtraction. Runs on the device. */
const N = 1024, HOP = 256;
function fft(re, im, inv) {
    for (let i = 1, j = 0; i < N; i++) {
        let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
        if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let len = 2; len <= N; len *= 2) {
        const a = ((inv ? 2 : -2) * Math.PI) / len;
        for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
            const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + len / 2, r = re[q] * c - im[q] * s, m = re[q] * s + im[q] * c;
            re[q] = re[p] - r; im[q] = im[p] - m; re[p] += r; im[p] += m;
        }
    }
}
export function denoiseSamples(x, strength = 2) {
    const win = Float32Array.from({ length: N }, (_, i) => Math.sin((Math.PI * i) / N)), starts = [];
    for (let s = -N + HOP; s < x.length; s += HOP) starts.push(s);
    const spectrum = (s) => { const re = new Float32Array(N), im = new Float32Array(N); for (let i = 0; i < N; i++) re[i] = (x[s + i] ?? 0) * win[i]; fft(re, im); return [re, im]; };
    // noise level per frequency = what is there in the quietest moments (sampled, so long files stay light on memory)
    const step = Math.max(1, Math.floor(starts.length / 400)), seen = starts.filter((s, i) => i % step === 0 && s >= 0 && s + N <= x.length).map(s => { const [re, im] = spectrum(s); return re.map((v, k) => Math.hypot(v, im[k])); });
    const noise = Float32Array.from({ length: N }, (_, k) => { const v = seen.map(f => f[k]).sort((a, b) => a - b); return (v[Math.floor(v.length * 0.2)] ?? 0) * 1.5; });
    const out = new Float32Array(x.length), prev = new Float32Array(N).fill(1);
    for (const s of starts) {
        const [re, im] = spectrum(s);
        for (let k = 0; k < N; k++) {
            const mag = Math.hypot(re[k], im[k]), g = Math.max(0.08, 1 - (strength * noise[k]) / (mag || 1));
            prev[k] = g > prev[k] ? g : 0.6 * prev[k] + 0.4 * g; // fast to open, slow to close: fewer watery artefacts
            re[k] *= prev[k]; im[k] *= prev[k];
        }
        fft(re, im, true);
        for (let i = 0; i < N; i++) if (s + i >= 0 && s + i < x.length) out[s + i] += (re[i] / N) * win[i] * 0.5;
    }
    return out;
}
export function denoise(buffer) {
    const out = new AudioBuffer({ length: buffer.length, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
    for (let c = 0; c < buffer.numberOfChannels; c++) out.copyToChannel(denoiseSamples(buffer.getChannelData(c)), c);
    return out;
}
