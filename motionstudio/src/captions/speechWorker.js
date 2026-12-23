import { KokoroTTS } from 'kokoro-js';

let tts = null;
self.onmessage = async ({ data: { text, voice } }) => {
    try {
        tts ??= await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'wasm' });
        // the model reads only a short passage at a time: speak long text in pieces and join them
        const parts = text.match(/[\s\S]{1,300}(?=\s|$)|[\s\S]{1,300}/g).map(p => p.trim()).filter(Boolean);
        const audio = [];
        let rate;
        for (const p of parts) { const out = await tts.generate(p, { voice }); audio.push(out.audio); rate = out.sampling_rate; }
        const samples = new Float32Array(audio.reduce((n, a) => n + a.length, 0));
        let at = 0;
        for (const a of audio) { samples.set(a, at); at += a.length; }
        self.postMessage({ samples, rate });
    } catch (e) { self.postMessage({ error: e.message }); }
};
