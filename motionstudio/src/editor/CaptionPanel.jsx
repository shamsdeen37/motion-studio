import { useState } from 'react';
import { transcribe, toLines } from '../captions/captions';
import { addLayer } from './ops';

const LANGS = [['english', 'English'], ['tamil', 'தமிழ்'], ['hindi', 'हिन्दी']];
const MODELS = [['Xenova/whisper-base', 'Fast'], ['Xenova/whisper-small', 'Better (bigger download)']];

/** clip: { buffer, start, end, offset, speed } of the sound to caption, or null. */
export default function CaptionPanel({ clip, commit }) {
    const [language, setLanguage] = useState('english'), [model, setModel] = useState(MODELS[0][0]), [status, setStatus] = useState(''), [busy, setBusy] = useState(false), [lines, setLines] = useState(null);
    const chips = (list, cur, set) => <div className="ed-chips">{list.map(([v, n]) => <button key={v} className={cur === v ? 'on' : ''} disabled={busy} onClick={() => set(v)}>{n}</button>)}</div>;
    async function run() {
        setBusy(true); setStatus('Preparing…');
        try {
            const found = toLines(await transcribe(clip.buffer, { language, model }, setStatus), clip);
            setLines(found.length ? found : null);
            setStatus(found.length ? 'Check the words, then add them to the video.' : 'No speech found.');
        } catch (e) { setStatus(`Captions failed: ${e.message}`); }
        setBusy(false);
    }
    function add() {
            commit(d => {
                d.textLayers = d.textLayers.filter(l => !l.caption); // running again replaces the old captions
                for (const line of lines.filter(x => x.text.trim())) {
                    const l = d.textLayers[addLayer(d, 'text', line.start)];
                    Object.assign(l, line, { caption: true, y: Math.round(d.height * 0.82), size: Math.round(Math.min(d.width, d.height) * 0.055), strokeW: 6 });
                }
            });
        setStatus('Captions added.'); setLines(null);
    }
    return (<div>
        <p className="ts-h">Auto captions</p>
        {chips(LANGS, language, setLanguage)}{chips(MODELS, model, setModel)}
        <button className="btn sm" disabled={busy || !clip} onClick={run}>{busy ? 'Working…' : 'Create captions'}</button>
        {lines && <div>
            <div style={{ maxHeight: '22dvh', overflowY: 'auto' }}>{lines.map((x, i) => <label key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0' }}><small>{x.start.toFixed(1)}s</small><input className="in" style={{ flex: 1, minWidth: 0 }} value={x.text} onChange={e => setLines(lines.map((y, n) => (n === i ? { ...y, text: e.target.value } : y)))}/></label>)}</div>
            <div className="ed-chips"><button className="on" onClick={add}>Add to video</button><button onClick={() => { setLines(null); setStatus(''); }}>Discard</button></div>
        </div>}
        <p className="ed-hint" role="status">{status || (clip ? 'The first run downloads a model. Use Wi-Fi.' : 'Add a video with sound, music or a voice-over first.')}</p>
    </div>);
}
