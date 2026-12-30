import { Volume2, Blend, Gauge, AudioLines, Mic, Upload, Ellipsis } from 'lucide-react';
import { FX } from '../audio/voiceFx';
import { SfxList, useStagedAudio } from './AudioPick';
import { MEDIA_ACCEPT } from '../audio/extract';
import MusicLibrary from './MusicLibrary';
import { Recorder, VolumePoints } from './SoundPanel';

export const SOUND_TOOLS = [['volume', 'Volume', Volume2], ['fade', 'Fade', Blend], ['speed', 'Speed', Gauge], ['beats', 'Beats', AudioLines], ['voice', 'Voice FX', Mic], ['more', 'More', Ellipsis]];

const Slider = ({ label, value, min, max, onChange }) => <label className="ts-r"><span>{label}<b>{Math.round(value * 100) / 100}</b></span><input type="range" min={min} max={max} step={0.05} value={value} onChange={e => onChange(+e.target.value)}/></label>;
const Chip = ({ on, onClick, children }) => <button className={'ts-chip' + (on ? ' on' : '')} aria-pressed={!!on} onClick={onClick}>{children}</button>;

/** Phone: one small panel per music tool, so the timeline stays in view. part 'add' needs no selected clip. */
export default function SoundTools({ part, clip, onSet, onSpeed, onBeats, onBeatCut, onFile, onSfx, onDone, onLoop, onFill, onReverse, time, preview, onLibrary }) {
    const [choose, staged] = useStagedAudio(async (...args) => { const ok=await onFile(...args); if(ok!==false)onDone(); return ok; });
    const title = part === 'add' ? 'Add music' : SOUND_TOOLS.find(t => t[0] === part)?.[1];
    return (<div className="ed-tsheet" role="dialog" aria-label={title}>
        <div className="ts-head"><b style={{ flex: 1 }}>{title}</b><button className="ts-done" onClick={onDone} aria-label="Done">✓</button></div>
        <div className="ts-body">
            {part !== 'add' && preview}
            {part === 'add' && <>
                <div className="ts-list">
                    <label className="ts-ic add"><Upload size={20}/><span>From phone</span><input type="file" hidden accept={MEDIA_ACCEPT} onChange={e => { if (e.target.files[0]) choose(e.target.files[0]); e.target.value = ''; }}/></label>
                    <Recorder onFile={choose}/>
                </div>
                {staged}
                <MusicLibrary onPick={async (...args) => { if(await onLibrary(...args)!==false)onDone(); }}/>
                <p className="ts-h">Sound effects</p>
                <SfxList onSfx={(id) => { onSfx(id); onDone(); }}/>
            </>}
            {part === 'volume' && <>
                <Slider label="Volume" min={0} max={4} value={clip.volume ?? 1} onChange={v => onSet('volume', v)}/>
                <Chip on={clip.muted} onClick={() => onSet('muted', clip.muted ? undefined : true)}>Mute</Chip>
            </>}
            {part === 'fade' && <>
                <Slider label="Fade in (s)" min={0} max={60} value={clip.fadeIn ?? 0} onChange={v => onSet('fadeIn', v)}/>
                <Slider label="Fade out (s)" min={0} max={60} value={clip.fadeOut ?? 0} onChange={v => onSet('fadeOut', v)}/>
            </>}
            {part === 'speed' && <>
                <div className="ts-list">{[0.5, 1, 1.5, 2].map(s => <Chip key={s} on={(clip.speed ?? 1) === s} onClick={() => onSpeed(s)}>{s}x</Chip>)}</div>
                <Slider label="Speed" min={0.1} max={10} value={clip.speed ?? 1} onChange={onSpeed}/>
                <Chip on={clip.keepPitch} onClick={() => onSet('keepPitch', clip.keepPitch ? undefined : true)}>Keep original pitch</Chip>
            </>}
            {part === 'beats' && <div className="ts-list"><Chip onClick={() => onBeats(clip)}>Find beats</Chip><Chip onClick={() => onBeatCut(2)}>Cut photos to beats</Chip></div>}
            {part === 'more' && <>
                <div className="ts-list">
                    <Chip on={clip.loop} onClick={() => onLoop(!clip.loop)}>Loop</Chip>
                    {clip.loop && <Chip onClick={onFill}>Fill the video</Chip>}
                    <Chip on={clip.reverse} onClick={onReverse}>Play backwards</Chip>
                    <Chip on={clip.duck != null} onClick={() => onSet('duck', clip.duck != null ? undefined : 0.25)}>This is a voice (lower other sounds)</Chip>
                </div>
                {clip.duck != null && <Slider label="Other sounds drop to" min={0} max={0.8} value={clip.duck} onChange={v => onSet('duck', v)}/>}
                <VolumePoints clip={clip} time={time} onSet={onSet}/>
            </>}
            {part === 'voice' && <div className="ts-list">{[['', 'None'], ...FX].map(([id, name]) => <Chip key={id} on={(clip.fx ?? '') === id} onClick={() => onSet('fx', id)}>{name}</Chip>)}</div>}
        </div>
    </div>);
}
