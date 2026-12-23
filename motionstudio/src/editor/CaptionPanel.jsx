import { useState } from 'react';
import { transcribe, toLines } from '../captions/captions';
import { addLayer } from './ops';

const LANGS = [['english', 'English'], ['tamil', 'தமிழ்'], ['hindi', 'हिन्दी']];
const MODELS = [['Xenova/whisper-base', 'Fast'], ['Xenova/whisper-small', 'Better (bigger download)']];

/** clip: { buffer, start, end, offset, speed } of the sound to caption, or null. */
export default function CaptionPanel({ clip, commit }) {
    const [language, setLanguage] = useState('english'), [model, setModel] = useState(MODELS[0][0]), [status, setStatus] = useState(''), [busy, setBusy] = useState(false);
    const chips = (list, cur, set) => <div className="ed-chips">{list.map(([v, n]) => <button key={v} className={cur === v ? 'on' : ''} disabled={busy} onClick={() => set(v)}>{n}</button>)}</div>;
    async function run() {
        setBusy(true); setStatus('Preparing…');
        try {
            const lines = toLines(await transcribe(clip.buffer, { language, model }, setStatus), clip);
            if (lines.length) commit(d => {
                d.textLayers = d.textLayers.filter(l => !l.caption); // running again replaces the old captions
                for (const line of lines) {
                    const l = d.textLayers[addLayer(d, 'text', line.start)];
                    Object.assign(l, line, { caption: true, y: Math.round(d.height * 0.82), size: Math.round(Math.min(d.width, d.height) * 0.055), strokeW: 6, scale: 1 });
                }
            });
            setStatus(lines.length ? `Added ${lines.length} captions.` : 'No speech found.');
        } catch (e) { setStatus(`Captions failed: ${e.message}`); }
        setBusy(false);
    }
    return (<div>
        <p className="ts-h">Auto captions</p>
        {chips(LANGS, language, setLanguage)}{chips(MODELS, model, setModel)}
        <button className="btn sm" disabled={busy || !clip} onClick={run}>{busy ? 'Working…' : 'Create captions'}</button>
        <p className="ed-hint" role="status">{status || (clip ? 'The first run downloads a model. Use Wi-Fi.' : 'Add a video with sound, music or a voice-over first.')}</p>
    </div>);
}
