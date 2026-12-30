import {report} from '../reports';
import { Component, useState } from 'react';
import { CRASH_MESSAGE } from '../cache/crashGuard';

const box = { position: 'fixed', zIndex: 9999, background: '#1c1c24', color: '#fff', font: '14px/1.5 system-ui, sans-serif' };
const btn = { padding: '10px 18px', borderRadius: 8, border: 0, cursor: 'pointer', fontWeight: 600 };

function CrashNotice() {
    const [open, setOpen] = useState(!!CRASH_MESSAGE);
    if (!open) return null;
    return (<div role="alert" style={{ ...box, left: 12, right: 12, bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', padding: 14, borderRadius: 12, border: '1px solid #f87171' }}>
        <p style={{ margin: '0 0 10px' }}>{CRASH_MESSAGE}</p>
        <button style={btn} onClick={() => setOpen(false)}>OK</button>
    </div>);
}

/** Without this, any error while drawing the screen leaves a blank page. */
export default class ErrorBoundary extends Component {
    state = { error: null };
    static getDerivedStateFromError(error) { return { error }; }
    componentDidCatch(error, info) { report('crash');if (import.meta.env.DEV) console.error(error, info.componentStack); }
    render() {
        const { error } = this.state;
        if (!error) return <>{this.props.children}<CrashNotice /></>;
        return (<div role="alert" style={{ ...box, inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, textAlign: 'center' }}>
            <h2 style={{ margin: 0 }}>Something went wrong</h2>
            <p style={{ margin: 0, opacity: 0.8, wordBreak: 'break-word' }}>{import.meta.env.DEV ? String(error?.message || error) : 'Reload to try again, or return home to reopen your project.'}</p>
            <button style={btn} onClick={() => window.location.reload()}>Reload</button>
            <a href="/" style={{ color: '#a5b4fc' }}>Go to home</a>
        </div>);
    }
}
