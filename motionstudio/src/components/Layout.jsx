import { Link, NavLink, Outlet } from 'react-router-dom';
import { Clapperboard } from 'lucide-react';
export function AdSlot({ label }) {
    // Replace with an AdSense <ins> unit once a real publisher/ad-unit ID is configured.
    return <div className="ad">Ad placeholder · {label}</div>;
}
export default function Layout() {
    return (<>
    <header className="nav"><div className="wrap">
      <Link to="/" className="logo"><Clapperboard color="#8B5CF6"/> Motion<span className="grad">Studio</span></Link>
      <nav><NavLink to="/" end>Home</NavLink><NavLink to="/explore">Templates</NavLink><NavLink to="/studio">Video editor</NavLink><NavLink to="/photo">Photo editor</NavLink><NavLink to="/about">About</NavLink></nav>
      <Link to="/explore" className="btn sm">Browse</Link>
    </div></header>
    <Outlet />
    <footer className="foot"><div className="wrap"><span>© MotionStudio · Videos render on your device.</span><Link to="/about">About</Link><Link to="/privacy">Privacy</Link><Link to="/terms">Terms</Link></div></footer>
  </>);
}
