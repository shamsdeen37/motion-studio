import { pipeline } from '@huggingface/transformers';

let asr = null, loaded = '';
self.onmessage = async ({ data: { audio, language, model } }) => {
    try {
        if (loaded !== model) {
            asr = await pipeline('automatic-speech-recognition', model, { dtype: 'q8', progress_callback: p => p.status === 'progress' && self.postMessage({ status: `Downloading model… ${Math.round(p.progress)}%` }) });
            loaded = model;
        }
        self.postMessage({ status: 'Listening…' });
        const out = await asr(audio, { language, task: 'transcribe', return_timestamps: true, chunk_length_s: 30, stride_length_s: 5 });
        self.postMessage({ chunks: out.chunks ?? [] });
    } catch (e) { self.postMessage({ error: e.message }); }
};
