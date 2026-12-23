import { useCallback, useEffect, useRef, useState } from 'react';
import { extractAudio, transcodeToMp4 } from '../audio/extract';
import { loadAudio as loadFile, saveAudio as saveFile } from '../audio/store'; // a plain on-device file store
import { sourceTime, speedAt } from './videoClips';

/** Loads the project's video files and keeps one <video> per clip in step with the playhead. */
export function useVideos(projectId, project, time, playing) {
    const [files, setFiles] = useState({}); // src -> { blob, url, duration, thumb, audio }
    const [tick, setTick] = useState(0);
    const players = useRef(new Map()), now = useRef({});
    now.current = { files, playing };

    const load = useCallback(async (src, blob) => {
        const url = URL.createObjectURL(blob), v = document.createElement('video');
        v.muted = true; v.playsInline = true; v.preload = 'auto';
        await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error('This browser cannot play that video. Try an MP4 (H.264) file.')); v.src = url; v.load(); v.play()?.then(() => v.pause()).catch(() => { }); }); // iOS loads no frames until play()
        if (!Number.isFinite(v.duration)) throw new Error('This video has no length information. Convert it to MP4 (H.264) and try again.');
        const c = document.createElement('canvas'); c.width = 90; c.height = Math.round((90 * v.videoHeight) / v.videoWidth) || 160;
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        const audio = await extractAudio(blob, { keepBlob: false }).then(r => r.buffer).catch(() => null); // null = the video has no sound
        const file = { blob, url, duration: v.duration, thumb: c.toDataURL('image/jpeg', 0.6), audio };
        setFiles(f => ({ ...f, [src]: file }));
        return file;
    }, []);

    const add = useCallback(async (file, src) => {
        let ready = file, info;
        try { info = await load(src, ready); }
        catch { ready = await transcodeToMp4(file); info = await load(src, ready); }
        saveFile(`${projectId}:${src}`, ready);
        return { src, duration: info.duration, name: file.name };
    }, [load, projectId]);

    const wanted = [...new Set((project.imageLayers ?? []).map(l => l.vid).filter(Boolean))].join();
    useEffect(() => { // reopen a saved project
        for (const src of wanted.split(',').filter(Boolean)) if (!now.current.files[src]) loadFile(`${projectId}:${src}`).then(b => b && load(src, b)).catch(() => { });
    }, [wanted, projectId, load]);

    /** Called by the renderer for every visible video layer. */
    const frame = useCallback((l, t) => {
        const file = now.current.files[l.vid]; if (!file) return null;
        const key = l.id ?? l.vid;
        let v = players.current.get(key);
        if (!v || v.src !== file.url) {
            v = document.createElement('video'); v.muted = true; v.playsInline = true; v.src = file.url;
            v.onseeked = v.onloadeddata = () => setTick(n => n + 1); // redraw once the frame is there
            players.current.set(key, v);
        }
        const at = sourceTime(l, t), play = now.current.playing;
        if (Math.abs(v.currentTime - at) > (play ? 0.25 : 0.02) && !v.seeking) v.currentTime = at;
        const rate = Math.min(16, Math.max(0.0625, speedAt(l, t) || 1));
        if (Math.abs(v.playbackRate - rate) > 0.02) v.playbackRate = rate;
        const moving = play && l.speed !== 0;
        if (moving && v.paused) v.play()?.catch(() => { });
        if (!moving && !v.paused) v.pause();
        return v.videoWidth ? v : null;
    }, []);

    useEffect(() => { // stop players the playhead has left
        for (const [key, v] of players.current) {
            const l = (project.imageLayers ?? []).find(x => (x.id ?? x.vid) === key);
            if (!v.paused && (!playing || !l || time < l.start || time >= l.end)) v.pause();
        }
    }, [time, playing, project.imageLayers]);

    return { files, frame, add, tick };
}
