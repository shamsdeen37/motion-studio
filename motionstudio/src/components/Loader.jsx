import './Loader.css';

export default function Loader({ text = 'Loading…', full }) {
    return (<div className={'ldr' + (full ? ' full' : '')} role="status">
        <div className="ldr-bars" aria-hidden="true">{[0, 1, 2, 3, 4].map(i => <i key={i} style={{ animationDelay: `${i * 0.12}s` }}/>)}</div>
        <p>{text}</p>
    </div>);
}
