import { KokoroTTS } from 'kokoro-js';

let tts = null;
self.onmessage = async ({ data: { text, voice } }) => {
    try {
        tts ??= await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'wasm' });
        const out = await tts.generate(text, { voice });
        self.postMessage({ samples: out.audio, rate: out.sampling_rate });
    } catch (e) { self.postMessage({ error: e.message }); }
};
