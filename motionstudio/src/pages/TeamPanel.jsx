import { useEffect, useState } from 'react';
import { call } from './adminApi';

const blank = { username: '', displayName: '', password: '', role: 'creator', permissions: [] };
const ROLE_NAMES = { creator: 'Creator', manager: 'Limited admin', admin: 'Full admin' };
const ACCESS = {
    manager: [['templates', 'Approve, edit and delete all templates'], ['music', 'Upload new music'], ['music_manage', 'Edit and delete music'], ['categories', 'Categories and home page']],
    creator: [['music', 'Upload new music']],
};

function Access({ role, value = [], disabled, onChange }) {
    return ACCESS[role] ? (<div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 13 }}>{ACCESS[role].map(([id, label]) => (
        <label key={id}><input type="checkbox" disabled={disabled} checked={value.includes(id)} onChange={e => onChange(e.target.checked ? [...value, id] : value.filter(p => p !== id && !(id === 'music' && p === 'music_manage')))}/> {label}</label>))}</div>) : null;
}

const RolePick = ({ value, ...props }) => (<select className="in" style={{ maxWidth: 150 }} aria-label="Role" value={value} {...props}>
    {Object.entries(ROLE_NAMES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>);

/** Admin only: create accounts, change role, disable/enable, reset password. The server enforces all of it. */
export default function TeamPanel({ meId }) {
    const [users, setUsers] = useState(null), [f, setF] = useState(blank);
    const [msg, setMsg] = useState(null), [busy, setBusy] = useState(false);
    const load = async () => setUsers((await call('/admin/users')).users);
    async function run(fn, ok) {
        setBusy(true); setMsg(null);
        try { await fn(); await load(); if (ok) setMsg({ ok: true, text: ok }); }
        catch (e) { setMsg({ text: e.message }); }
        finally { setBusy(false); }
    }
    useEffect(() => { run(async () => {}); }, []);
    const patch = (u, body, ok) => run(() => call(`/admin/users/${u.id}`, { method: 'PATCH', body }), ok);
    const add = (e) => { e.preventDefault(); run(async () => { await call('/admin/users', { method: 'POST', body: f }); setF(blank); }, `Account “${f.username}” created.`); };
    const field = (k, props) => <input className="in" style={{ maxWidth: 190 }} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} {...props}/>;

    return (<>
        <h3 style={{ marginTop: 28 }}>Team</h3>
        <form onSubmit={add} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
            {field('username', { placeholder: 'Username', autoCapitalize: 'none', autoComplete: 'off' })}
            {field('displayName', { placeholder: 'Display name' })}
            {field('password', { placeholder: 'Password (8+ characters)', type: 'password', autoComplete: 'new-password' })}
            <RolePick value={f.role} onChange={e => setF({ ...f, role: e.target.value, permissions: [] })}/>
            <button className="btn sm" disabled={busy || !f.username.trim() || f.password.length < 8}>Create account</button>
            <div style={{ width: '100%' }}><Access role={f.role} value={f.permissions} onChange={permissions => setF({ ...f, permissions })}/></div>
        </form>
        {msg && <p className={msg.ok ? '' : 'err'} role="status">{msg.text}</p>}
        {users === null ? <p>Loading…</p> : <div style={{ overflowX: 'auto' }}><table className="rt" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}><tbody>
            {users.map(u => (<tr key={u.id} style={{ borderTop: '1px solid rgba(128,128,128,.25)', opacity: u.active ? 1 : 0.55 }}>
                <td style={{ padding: '8px 6px' }}>{u.displayName}<br/><small style={{ color: 'var(--m)' }}>{u.username} · {ROLE_NAMES[u.role]}{u.active ? '' : ' · disabled'}</small>
                    {u.id !== meId && <Access role={u.role} value={u.permissions} disabled={busy} onChange={permissions => patch(u, { permissions }, 'Access updated.')}/>}</td>
                <td><small>{u.lastLogin ? `Last login ${new Date(u.lastLogin).toLocaleDateString()}` : 'Never logged in'}</small></td>
                <td style={{ whiteSpace: 'nowrap' }}>{u.id === meId ? <small>You</small> : <>
                    <RolePick value={u.role} disabled={busy} onChange={e => patch(u, { role: e.target.value }, 'Role changed.')}/>{' '}
                    <button className="btn ghost sm" disabled={busy} onClick={() => patch(u, { active: !u.active })}>{u.active ? 'Disable' : 'Enable'}</button>{' '}
                    <button className="btn ghost sm" disabled={busy} onClick={() => { const p = window.prompt(`New password for ${u.username} (8+ characters)`); if (p) patch(u, { password: p }, 'Password reset.'); }}>Reset password</button>
                </>}</td>
            </tr>))}
        </tbody></table></div>}
    </>);
}
