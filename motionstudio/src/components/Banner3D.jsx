import { Link } from 'react-router-dom';
import { Baby, Cake, Flame, Gem, Heart, Music, Plane, Sparkles, Sun, Users } from 'lucide-react';
import './Banner3D.css';

const FRAMES = [['Birthday', Cake, '#ec4899', '#7c3aed'], ['Wedding', Gem, '#f59e0b', '#be185d'], ['Pongal', Sun, '#facc15', '#ea580c'], ['Love', Heart, '#fb7185', '#9f1239'],
    ['Baby', Baby, '#38bdf8', '#6366f1'], ['Travel', Plane, '#2dd4bf', '#1d4ed8'], ['Friends', Users, '#a3e635', '#047857'], ['Diwali', Flame, '#fb923c', '#7e22ce']];

/** Home banner: a slowly turning 3D reel of video frames. Pure CSS; the pointer only tilts it. */
export default function Banner3D() {
    const tilt = (e) => {
        const el = e.currentTarget, box = el.getBoundingClientRect();
        el.style.setProperty('--rx', `${-10 - ((e.clientY - box.top) / box.height - 0.5) * 14}deg`);
        el.style.setProperty('--ry', `${((e.clientX - box.left) / box.width - 0.5) * 24}deg`);
    };
    const rest = (e) => { e.currentTarget.style.removeProperty('--rx'); e.currentTarget.style.removeProperty('--ry'); };
    return (<Link to="/explore" className="b3d" aria-label="Browse all video templates" onPointerMove={tilt} onPointerLeave={rest}>
        <div className="b3d-tilt" aria-hidden="true">
            <div className="b3d-ring">
                {FRAMES.map(([name, Icon, a, b], i) => <div key={name} className="b3d-frame" style={{ '--i': i, '--a': a, '--b': b }}><Icon size={34} /><b>{name}</b></div>)}
            </div>
        </div>
        <span className="b3d-chip one" aria-hidden="true"><Music size={16} /> Add your music</span>
        <span className="b3d-chip two" aria-hidden="true"><Sparkles size={16} /> Export MP4</span>
    </Link>);
}
