import {loadManifest} from './templates/catalog';
import {startReports} from './reports';
startReports();
import { createRoot } from 'react-dom/client';
import App from './pages/App';
import ErrorBoundary from './components/ErrorBoundary';
import './styles/global.css';
import './styles/responsive.css';
import './styles/studio-theme.css';
import './styles/refresh.css';
import './styles/nova.css';
// Share the first catalog request with useMeta/usePage while React mounts.
if(['/', '/explore', '/explore/','/reels'].includes(location.pathname)||location.pathname.startsWith('/reels/'))void loadManifest().catch(()=>{});
createRoot(document.getElementById('root')).render(<ErrorBoundary><App /></ErrorBoundary>);

import {startWebAnalytics} from './cloudflareWeb';
if(import.meta.env.PROD)startWebAnalytics();
