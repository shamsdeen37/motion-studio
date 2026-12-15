import { useMemo, useState } from 'react';
import { DEFAULT_STRENGTH, LOOK_CATEGORIES, ORIGINAL, currentLook, lookCss, lookWash, looksIn } from './filters';

/** One small cover-cropped (3:4) copy of the photo, shared by every thumbnail, so 100+ previews cost one image decode. */
export function useThumb(photo, w = 120, h = 160) {
    return useMemo(() => {
        if (!photo || typeof document === 'undefined') return '';
        try {
            const iw = photo.videoWidth || photo.width, ih = photo.videoHeight || photo.height;
            if (!iw || !ih) return '';
            const c = document.createElement('canvas'); c.width = w; c.height = h;
            const s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
            c.getContext('2d').drawImage(photo, (w - dw) / 2, (h - dh) / 2, dw, dh);
            return c.toDataURL('image/jpeg', 0.82);
        } catch { return ''; }
    }, [photo, w, h]);
}

function Thumb({ look, src, on, onClick }) {
    const washes = lookWash(look, 1), css = lookCss(look, 1);
    return (<button className={'lk' + (on ? ' on' : '')} onClick={onClick} aria-label={look.name} aria-pressed={on} title={look.name}>
        <span className="lk-img">
            {src ? <img src={src} alt="" draggable={false} style={css ? { filter: css } : undefined} /> : <b className="lk-ph" style={css ? { filter: css } : undefined} />}
            {washes?.map((w, i) => <i key={i} style={{ background: w.c, mixBlendMode: w.m, opacity: w.a }} />)}
        </span>
        <span className="lk-n">{look.name}</span>
    </button>);
}

/**
 * Filter picker: category tabs, a strip of live thumbnails (your own photo with each look on it), and a strength slider.
 *   photo   - ImageBitmap / canvas used for the thumbnails
 *   layer   - the photo layer being edited (shows which look is on); undefined when editing every clip
 *   onPick(look | null, strength, merge) - merge is true while the slider is dragged, so one drag = one undo step
 */
export default function LookPicker({ photo, layer, onPick }) {
    const cur = currentLook(layer), src = useThumb(photo);
    const [cat, setCat] = useState(cur?.look.cat ?? 'basic'), [kLocal, setK] = useState(DEFAULT_STRENGTH);
    const k = cur?.k ?? kLocal, none = !!layer && !layer.filter && !layer.wash;
    const pick = (look) => onPick(look, k, false);
    return (<div className="lk-wrap">
        <div className="lk-cats" role="tablist">{LOOK_CATEGORIES.map(([id, n]) => <button key={id} role="tab" aria-selected={cat === id} className={'lk-cat' + (cat === id ? ' on' : '')} onClick={() => setCat(id)}>{n}</button>)}</div>
        <div className="lk-row">
            <Thumb look={ORIGINAL} src={src} on={none} onClick={() => onPick(null, k, false)} />
            {looksIn(cat).map(l => <Thumb key={l.id} look={l} src={src} on={cur?.look.id === l.id} onClick={() => pick(l)} />)}
        </div>
        {cur && <label className="ts-r"><span>Strength<b>{k}</b></span><input type="range" min={0} max={100} step={1} value={k} onChange={e => { const v = +e.target.value; setK(v); onPick(cur.look, v, true); }} /></label>}
    </div>);
}
