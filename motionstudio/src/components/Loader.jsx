import './Loader.css';

export default function Loader({ text = 'Loading…' }) {
    return (<div className="ldr" role="status">
        <div className="ldr-ring" aria-hidden="true"><i/><span/></div>
        <div className="ldr-bars" aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6].map(i => <b key={i} style={{ animationDelay: `${i * 0.1}s` }}/>)}</div>
        <p>{text}</p>
    </div>);
}
