import { Link } from 'react-router-dom';
import { Upload, Wand2, Download, Sparkles } from 'lucide-react';
import { labelOf } from '../templates/meta';
import { useMeta, usePage } from '../hooks/useCatalog';
import TemplateCard from '../components/TemplateCard';
import { AdSlot } from '../components/Layout';
export default function Home() {
    const { meta } = useMeta();
    const { data } = usePage({ sort: 'trending', page: 1, size: 8 }); // only the first 8 — never the whole catalogue
    const tax = meta?.taxonomy, counts = meta?.counts;
    return (<>
    <section className="hero"><div className="wrap">
      <span className="chip"><Sparkles size={10}/> 100% in-browser · no uploads</span>
      <h1 style={{ marginTop: 16 }}>Create Stunning Videos <span className="grad">in Seconds</span></h1>
      <p>Pick an animated template, drop in your photos, preview the real animation and export an MP4 — all on your own device.</p>
      <Link to="/explore" className="btn">Browse Templates</Link>
    </div></section>
    <div className="wrap">
      <AdSlot label="Homepage banner"/>
      <section className="sec"><h2>Trending Templates <Link to="/explore">View all{meta ? ` ${meta.total}` : ''} →</Link></h2><div className="grid">{data?.items.map(t => <TemplateCard key={t.id} t={t} tax={tax}/>)}</div></section>
      {tax && <section className="sec"><h2>Festivals <Link to="/explore">All festivals →</Link></h2><div className="cats">{tax.festivals.filter(f => counts.festival[f.id]).map(f => <Link key={f.id} className="cat" to={`/explore?fest=${f.id}`}>{labelOf(f)} · {labelOf(f, 'ta')}<small>{counts.festival[f.id]}</small></Link>)}</div></section>}
      {tax && <section className="sec"><h2>Popular Categories</h2><div className="cats">{tax.categories.filter(c => counts.category[c.id]).map(c => <Link key={c.id} className="cat" to={`/explore?cat=${c.id}`}>{labelOf(c)}<small>{counts.category[c.id]}</small></Link>)}</div></section>}
      <section className="sec"><h2>How It Works</h2><div className="steps">
        {[[Wand2, 'Pick a template'], [Upload, 'Add your photos'], [Download, 'Export MP4']].map(([I, s], i) => { const Ic = I; return <div className="step" key={i}><Ic color="#8B5CF6"/><h3 style={{ margin: '12px 0 6px' }}>{i + 1}. {s}</h3><p style={{ color: 'var(--m)', margin: 0 }}>{['Real animated edits with flashes, shakes and glitches.', 'Photos stay on your device and fill the slots.', 'Rendered locally frame by frame, then downloaded.'][i]}</p></div>; })}
      </div></section>
    </div></>);
}
