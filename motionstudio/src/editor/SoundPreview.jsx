import { useEffect, useRef, useState } from 'react';
import { Mixer, tracksFor } from '../audio/sounds';
import { denoise } from '../audio/denoise';

/** Listen to one sound or video clip on its own, before and after the edit. clean: compare noise reduction instead of the clip's effects. */
export default function SoundPreview({ item, buffers, clean, onPlay }) {
    const mixer = useRef(null), timer = useRef(null), [on, setOn] = useState('');
    const stop = () => { clearTimeout(timer.current); mixer.current?.stop(); setOn(''); };
    useEffect(() => stop, [item?.id]);
    const key = item?.vid ?? item?.src;
    if (!item || !buffers[key]) return null;
    function play(which) {
        if (on === which) return stop();
        stop(); onPlay?.();
        const c = { ...item, hidden: false, muted: false, volume: item.volume || 1, loop: false, ...(which === 'before' && !clean ? { fx: '', fadeIn: 0, fadeOut: 0, speed: 1, volume: 1 } : {}) };
        const [track] = tracksFor(item.vid ? { imageLayers: [c] } : { audioClips: [c] }, null, buffers);
        if (!track) return;
        track.cfg = { ...track.cfg, start: 0 };
        let secs = Math.min(10, (track.cfg.trimEnd - track.cfg.trimStart) / (track.cfg.speed || 1));
        if (clean) { // only a short sample is processed, so it is quick on phones
            const b = track.buffer, from = Math.floor(track.cfg.trimStart * b.sampleRate), len = Math.max(1, Math.min(b.length - from, b.sampleRate * 6));
            let part = new AudioBuffer({ length: len, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
            for (let i = 0; i < b.numberOfChannels; i++) part.copyToChannel(b.getChannelData(i).subarray(from, from + len), i);
            if (which === 'after') part = denoise(part);
            track.buffer = part;
            track.cfg = { ...track.cfg, trimStart: 0, trimEnd: part.duration, fileDuration: part.duration, reverse: false };
            secs = part.duration / (track.cfg.speed || 1);
        }
        mixer.current ??= new Mixer();
        mixer.current.play([track], 0);
        setOn(which);
        timer.current = setTimeout(stop, secs * 1000 + 100);
    }
    return (<div className="ed-chips" role="group" aria-label="Preview sound">
        {[['before', clean ? 'Listen: original' : 'Listen: before'], ['after', clean ? 'Listen: cleaned' : 'Listen: after']].map(([id, name]) =>
            <button key={id} className={on === id ? 'on' : ''} onClick={() => play(id)}>{on === id ? '■ Stop' : `▶ ${name}`}</button>)}
    </div>);
}
