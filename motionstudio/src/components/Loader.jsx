import './Loader.css';

/** Three photo frames shuffle into a video while a playhead runs along the timeline. full = the app's opening screen. */
export default function Loader({ text = 'Loading…', full = false }) {
    return (<div className="ldr" role="status">
        <div className="ldr-deck" aria-hidden="true">{[0, 1, 2].map(i => <i key={i} style={{ animationDelay: `${-i * 0.8}s` }}><u/></i>)}</div>
        {full && <strong className="ldr-name" aria-hidden="true">Motion<span>Studio</span></strong>}
        <div className="ldr-line" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <b key={i} style={{ animationDelay: `${i * 0.1}s` }}/>)}<em/></div>
        <p>{text}</p>
    </div>);
}
