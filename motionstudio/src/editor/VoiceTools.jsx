import { useRef, useState } from 'react';

const VOICES = [['af_heart', 'Woman (US)'], ['am_michael', 'Man (US)'], ['bf_emma', 'Woman (UK)'], ['bm_george', 'Man (UK)']];

export default function VoiceTools({ onSpeech, onDenoise, preview, cleanPreview }) {
    const [text, setText] = useState(''), [voice, setVoice] = useState(VOICES[0][0]), [status, setStatus] = useState(''), [busy, setBusy] = useState(false);
    const worker = useRef(null);
    function speak() {
        setBusy(true); setStatus('Creating the voice. The first time downloads a model.');
        worker.current ??= new Worker(new URL('../captions/speechWorker.js', import.meta.url), { type: 'module' });
        const fail = (m) => { worker.current?.terminate(); worker.current = null; setBusy(false); setStatus(`Failed: ${m}`); };
        worker.current.onerror = (e) => fail(e.message);
        worker.current.onmessage = ({ data }) => { if (data.error) return fail(data.error); onSpeech(data.samples, data.rate, text); setBusy(false); setStatus('Added to the timeline.'); };
        worker.current.postMessage({ text, voice });
    }
    return (<div>
        <p className="ts-h">Text to speech (English)</p>
        <textarea className="in" rows={3} maxLength={300} value={text} placeholder="Type what the voice should say" onChange={e => setText(e.target.value)}/>
        <div className="ed-chips">{VOICES.map(([v, n]) => <button key={v} className={voice === v ? 'on' : ''} onClick={() => setVoice(v)}>{n}</button>)}</div>
        <button className="btn sm" disabled={busy || !text.trim()} onClick={speak}>{busy ? 'Working…' : 'Create voice'}</button>
        <p className="ts-h">Noise reduction</p>
        {cleanPreview}
        <button className="btn ghost sm" disabled={busy} onClick={onDenoise}>Clean the selected sound</button>
        {preview && <><p className="ts-h">Voice effect and edits</p>{preview}</>}
        <p className="ed-hint" role="status">{status}</p>
    </div>);
}
