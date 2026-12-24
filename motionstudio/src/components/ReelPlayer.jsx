import { reelOf } from '../editor/EntryGate';
import './ReelPlayer.css';

/** The template's recommended reel: player (Instagram, YouTube or a video file) and a link to open it. */
export default function ReelPlayer({ reel, small = false }) {
    const r = reelOf(reel);
    if (!r) return null;
    return (<div className={'reel' + (small ? ' small' : '')}>
        <h2>{r.title ?? 'Recommended reel'}</h2>
        {(r.video || r.frame) && <div className="reel-box">
            {r.video ? <video src={r.url} controls playsInline/> : <iframe src={r.frame} title="Recommended reel" loading="lazy" allow="autoplay; encrypted-media" allowFullScreen/>}
        </div>}
        <a href={r.url} target="_blank" rel="noreferrer">Open reel</a>
    </div>);
}
