/** Returns { channels: Float32Array[], length } for edit = { start, end, fadeIn, fadeOut, volume } (seconds, 0-2). */
export function cutSamples(buffer, { start, end, fadeIn = 0, fadeOut = 0, volume = 1 }) {
    const sr = buffer.sampleRate, from = Math.max(0, Math.round(start * sr)), to = Math.min(buffer.length, Math.round(end * sr));
    const length = Math.max(1, to - from), a = fadeIn * sr, b = fadeOut * sr;
    const channels = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, c) => {
        const out = buffer.getChannelData(c).slice(from, from + length);
        for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, Math.min(1, out[i] * volume * (a ? Math.min(1, i / a) : 1) * (b ? Math.min(1, (length - 1 - i) / b) : 1)));
        return out;
    });
    return { channels, length };
}
export function cutBuffer(buffer, edit) {
    const { channels, length } = cutSamples(buffer, edit);
    const out = new AudioBuffer({ numberOfChannels: channels.length, length, sampleRate: buffer.sampleRate });
    channels.forEach((d, c) => out.copyToChannel(d, c));
    return out;
}
