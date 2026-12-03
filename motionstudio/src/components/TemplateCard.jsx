import { memo, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Image, Timer } from 'lucide-react';
import { colorsOf, labelOf, ratioOf } from '../templates/meta';
import TemplatePreview from './TemplatePreview';

/** t = a manifest item (listing data only); tax = manifest.taxonomy. Hovering (mouse only) plays a small live preview with demo photos. */
function TemplateCard({ t, tax }) {
    const [a, b] = colorsOf(t, tax);
    const fest = t.festival && tax?.festivals.find(f => f.id === t.festival), cat = tax?.categories.find(c => c.id === t.category);
    const thumb = t.thumb && (/^(https?:)?\/\//.test(t.thumb) ? t.thumb : `${import.meta.env?.BASE_URL ?? '/'}templates/${t.thumb}`); // absolute URL (CDN) or path under public/templates/
    const [live, setLive] = useState(false), [ready, setReady] = useState(false), timer = useRef(0);
    useEffect(() => () => clearTimeout(timer.current), []);
    // 250 ms hover-intent: sweeping the mouse across the grid starts nothing, so no template bodies are fetched for cards you only passed over
    const enter = (e) => { if (e.pointerType !== 'mouse') return; clearTimeout(timer.current); timer.current = setTimeout(() => setLive(true), 250); };
    const leave = () => { clearTimeout(timer.current); setLive(false); setReady(false); };
    return (<Link to={`/editor/${t.id}`} className="card" onPointerEnter={enter} onPointerLeave={leave}>
      <div className="thumb" style={{ background: `linear-gradient(160deg,${a},${b})` }}>
        {thumb && <img src={thumb} alt="" loading="lazy" decoding="async"/>}
        {live && <div className={'thumb-preview' + (ready ? ' on' : '')}><TemplatePreview id={t.id} onReady={() => setReady(true)}/></div>}
        <span>{t.hook}</span>
        {t.lang === 'ta' && <em className="langtag">தமிழ்</em>}
        {live && ready && <em className="livetag">PREVIEW</em>}
      </div>
      <div className="body"><h3>{t.name}</h3>
        <div className="meta"><span className="chip">{fest ? labelOf(fest) : labelOf(cat) || t.category}</span><span className="chip"><Timer size={10}/> {t.duration}s</span><span className="chip"><Image size={10}/> {t.requiredImages}</span><span className="chip">{ratioOf(t)}</span></div>
        <span className="btn sm" style={{ width: '100%', justifyContent: 'center' }}>Use Template</span></div>
    </Link>);
}
export default memo(TemplateCard);
