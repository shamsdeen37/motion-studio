import { useRef, useState } from 'react';
import { useStagedAudio } from './AudioPick';
import { bufferToWav } from '../audio/extract';

const VOICES = [['af_heart', 'Woman (US)'], ['am_michael', 'Man (US)'], ['bf_emma', 'Woman (UK)'], ['bm_george', 'Man (UK)']];

export default function VoiceTools({ onSpeech, onDenoise, preview, cleanPreview }) {
    const [text, setText] = useState(''), [voice, setVoice] = useState(VOICES[0][0]), [status, setStatus] = useState(''), [busy, setBusy] = useState(false);
    const worker = useRef(null), made = useRef(null);
    const [choose, staged] = useStagedAudio(() => { const m = made.current; onSpeech(m.samples, m.rate, m.text); setStatus('Added to the timeline.'); },false);
    function speak() {
        setBusy(true); setStatus('Creating the voice. The first time downloads a model.');
        worker.current ??= new Worker(new URL('../captions/speechWorker.js', import.meta.url), { type: 'module' });
        const fail = (m) => { worker.current?.terminate(); worker.current = null; setBusy(false); setStatus(`Failed: ${m}`); };
        worker.current.onerror = (e) => fail(e.message);
        worker.current.onmessage = ({ data }) => { if (data.error) return fail(data.error); made.current = { samples: data.samples, rate: data.rate, text };
            const buf = new AudioBuffer({ length: data.samples.length, numberOfChannels: 1, sampleRate: data.rate }); buf.copyToChannel(data.samples, 0);
            choose(new File([bufferToWav(buf)], `Voice: ${text.slice(0, 24)}.wav`, { type: 'audio/wav' })); setBusy(false); setStatus('Listen, then tap Add.'); };
        worker.current.postMessage({ text, voice });
    }
    return (<div>
        <p className="ts-h">Text to speech (English)</p>
        <textarea className="in" rows={3} value={text} placeholder="Type what the voice should say" onChange={e => setText(e.target.value)}/>
        <div className="ed-chips">{VOICES.map(([v, n]) => <button key={v} className={voice === v ? 'on' : ''} onClick={() => setVoice(v)}>{n}</button>)}</div>
        <button className="btn sm" disabled={busy || !text.trim()} onClick={speak}>{busy ? 'Working…' : 'Create voice'}</button>
        {staged}
        <p className="ts-h">Noise reduction</p>
        {cleanPreview}
        <button className="btn ghost sm" disabled={busy} onClick={onDenoise}>Clean the selected sound</button>
        {preview && <><p className="ts-h">Voice effect and edits</p>{preview}</>}
        <p className="ed-hint" role="status">{status}</p>
    </div>);
}
