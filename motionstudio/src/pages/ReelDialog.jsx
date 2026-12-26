import useBack from '../hooks/useBack';
import { useState } from 'react';

/** Asked every time a creator sends a template to review: a reference reel link, or an explicit "none". */
export default function ReelDialog({ name, initial = '', onSubmit, onCancel }) {
    const [url, setUrl] = useState(initial);
    useBack(true, onCancel);
    const ok = /^https:\/\/\S+\.\S+/.test(url.trim());
    return (<div className="modal" onKeyDown={e => e.key === 'Escape' && onCancel()}>
        <form role="dialog" aria-modal="true" aria-label="Reference reel" onSubmit={e => { e.preventDefault(); if (ok) onSubmit(url.trim()); }}>
            <h3>Reference reel for “{name}”</h3>
            <p className="adm-muted">Paste the reel you based this on, so the admin can compare.</p>
            <input className="in" type="url" autoFocus placeholder="https://www.instagram.com/reel/…" value={url} onChange={e => setUrl(e.target.value)}/>
            <div className="lib-actions">
                <button className="btn sm" disabled={!ok}>Send with link</button>
                <button type="button" className="btn ghost sm" onClick={() => onSubmit('')}>I have no reference (None)</button>
                <button type="button" className="btn ghost sm" onClick={onCancel}>Cancel</button>
            </div>
        </form>
    </div>);
}
