import './AddingImages.css';

/** Progress of a bulk photo add. Appears only if it takes longer than a moment (see the CSS delay). */
export default function AddingImages({ adding, floating = false }) {
    if (!adding) return null;
    const { done, total } = adding;
    return (<div className={'adding' + (floating ? ' floating' : '')} role="status">
        <span className="adding-spin"/>
        <span>Adding images: {done} of {total}</span>
        <progress max={total} value={done}/>
    </div>);
}

/** "Use these 6 for the other 14": repeats the chosen photos in the empty places. */
export function FillRest({ have, missing, onFill }) {
    if (!have || !missing) return null;
    return (<button type="button" className="btn ghost" onClick={onFill}>
        {have === 1 ? 'Use this photo' : `Use these ${have} photos`} for the other {missing}
    </button>);
}
