import { memo } from 'react';
import { Link } from 'react-router-dom';
import { Image, Timer } from 'lucide-react';
import { colorsOf, labelOf, ratioOf } from '../templates/meta';

/** t = a manifest item (listing data only); tax = manifest.taxonomy. */
function TemplateCard({ t, tax }) {
    const [a, b] = colorsOf(t, tax);
    const fest = t.festival && tax?.festivals.find(f => f.id === t.festival), cat = tax?.categories.find(c => c.id === t.category);
    const thumb = t.thumb && (/^(https?:)?\/\//.test(t.thumb) ? t.thumb : `${import.meta.env?.BASE_URL ?? '/'}templates/${t.thumb}`); // absolute URL (CDN) or path under public/templates/
    return (<Link to={`/editor/${t.id}`} className="card">
      <div className="thumb" style={{ background: `linear-gradient(160deg,${a},${b})` }}>
        {thumb && <img src={thumb} alt="" loading="lazy" decoding="async"/>}
        <span>{t.hook}</span>
        {t.lang === 'ta' && <em className="langtag">தமிழ்</em>}
      </div>
      <div className="body"><h3>{t.name}</h3>
        <div className="meta"><span className="chip">{fest ? labelOf(fest) : labelOf(cat) || t.category}</span><span className="chip"><Timer size={10}/> {t.duration}s</span><span className="chip"><Image size={10}/> {t.requiredImages}</span><span className="chip">{ratioOf(t)}</span></div>
        <span className="btn sm" style={{ width: '100%', justifyContent: 'center' }}>Use Template</span></div>
    </Link>);
}
export default memo(TemplateCard);
