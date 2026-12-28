// Accounts for the admin panel: admins (everything) and creators (their own templates only, enforced in part 2).
// Passwords are hashed with scrypt (built into Node, no extra package). Only the hash is stored.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { pool } from './store.js';

const scrypt = promisify(crypto.scrypt);
export const ROLES = ['admin', 'manager', 'creator']; // manager = an admin with limited access
// What can be switched on per account. A full admin always has all of them; only a full admin can manage accounts.
export const PERMISSIONS = ['templates', 'music', 'music_manage', 'categories'];
const ALLOWED = { manager: PERMISSIONS, creator: ['music'] };
function permsFor(role, list) {
    const set = new Set((Array.isArray(list) ? list : []).filter(p => ALLOWED[role]?.includes(p)));
    if (set.has('music_manage')) set.add('music');
    return [...set];
}
export const can = (u, p) => u?.role === 'admin' || !!u?.permissions?.includes(p);
export const USERNAME_RE = /^[a-z0-9][a-z0-9_.-]{2,31}$/;

export async function hashPassword(pw) {
    const salt = crypto.randomBytes(16);
    const key = await scrypt(String(pw), salt, 64);
    return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
export async function checkPassword(pw, stored) {
    const [alg, s, k] = String(stored ?? '').split('$');
    if (alg !== 'scrypt' || !s || !k) return false;
    const want = Buffer.from(k, 'base64'), got = await scrypt(String(pw), Buffer.from(s, 'base64'), want.length);
    return crypto.timingSafeEqual(got, want);
}
const DUMMY = await hashPassword('not-a-real-password'); // checked when the username does not exist, so timing does not reveal valid names

export function passwordProblem(pw) {
    if (typeof pw !== 'string' || pw.length < 12) return 'Password must be at least 12 characters.';
    if (pw.length > 200) return 'Password is too long.';
    return null;
}

const pub = (r) => r && { id: r.id, username: r.username, displayName: r.display_name || r.username, role: r.role, active: r.active, permissions: r.role === 'admin' ? PERMISSIONS : permsFor(r.role, r.permissions) };

/** Creates the table (safe to run on every start) and, if there is no admin yet, makes one from ADMIN_USERNAME / ADMIN_PASSWORD. */
export async function ensureUsers({ username = 'admin', password } = {}) {
    await pool.query(`create table if not exists users (
        id            serial primary key,
        username      text not null unique check (username ~ '^[a-z0-9][a-z0-9_.-]{2,31}$'),
        display_name  text not null default '',
        role          text not null check (role in ('admin','creator')),
        password_hash text not null,
        active        boolean not null default true,
        created_at    timestamptz not null default now(),
        last_login    timestamptz
    )`);
    await pool.query('alter table users add column if not exists session_version integer not null default 1');
    // limited admins + per-account access (safe to run on every start)
    await pool.query(`alter table users add column if not exists permissions text[] not null default '{}'`);
    await pool.query(`do $$ begin
      if not exists(select 1 from pg_constraint where conname='users_role_check' and conrelid='users'::regclass and pg_get_constraintdef(oid) like '%manager%') then
        alter table users drop constraint if exists users_role_check, add constraint users_role_check check (role in ('admin','manager','creator'));
      end if; end $$`);
    const { rows } = await pool.query("select 1 from users where role = 'admin' and active limit 1");
    if (rows.length) return { created: false };
    const existing=await pool.query('select 1 from users limit 1');
    if(existing.rows.length)throw Error('Existing accounts but no active full admin. Use operator recovery; bootstrap will not reset accounts.');
    if (!password) throw new Error('No admin account exists yet. Set ADMIN_PASSWORD (and optionally ADMIN_USERNAME) once so the first admin can be created.');
    const u = String(username).trim().toLowerCase();
    if (!USERNAME_RE.test(u)) throw new Error('ADMIN_USERNAME must be 3-32 characters: a-z, 0-9, _ . -');
    const pp = passwordProblem(password); if (pp) throw new Error('ADMIN_PASSWORD: ' + pp);
    await pool.query(
        `insert into users (username, display_name, role, password_hash) values ($1, $1, 'admin', $2)
         on conflict (username) do nothing`,
        [u, await hashPassword(password)]);
    return { created: true, username: u };
}

export async function getActive(id,version) {
    if(!Number.isInteger(version))return null;
    const {rows}=await pool.query('select id, username, display_name, role, active, permissions from users where id=$1 and active and session_version=$2',[id,version]);
    return pub(rows[0])||null;
}

/** Returns the public user on success, null on any failure (unknown name, wrong password, disabled). */
export async function verifyLogin(username, password) {
    const { rows } = await pool.query('select * from users where username = $1', [String(username ?? '').trim().toLowerCase()]);
    const r = rows[0];
    const ok = await checkPassword(password ?? '', r?.password_hash ?? DUMMY);
    if (!r || !ok || !r.active) return null;
    pool.query('update users set last_login = now() where id = $1', [r.id]).catch(() => { });
    return {...pub(r),session_version:r.session_version};
}

export async function listUsers() {
    const { rows } = await pool.query('select id, username, display_name, role, active, permissions, created_at as "createdAt", last_login as "lastLogin" from users order by role, username');
    return rows.map(r => ({ ...pub(r), createdAt: r.createdAt, lastLogin: r.lastLogin }));
}

const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });

export async function createUser({ username, displayName, password, role = 'creator', permissions }) {
    const u = String(username ?? '').trim().toLowerCase();
    if (!USERNAME_RE.test(u)) throw bad('Username must be 3-32 characters: a-z, 0-9, _ . - (start with a letter or digit).');
    if (!ROLES.includes(role)) throw bad('Role must be "admin", "manager" or "creator".');
    const p = passwordProblem(password); if (p) throw bad(p);
    try {
        const { rows } = await pool.query('insert into users (username, display_name, role, password_hash, permissions) values ($1,$2,$3,$4,$5) returning id, username, display_name, role, active, permissions',
            [u, String(displayName ?? '').trim().slice(0, 80) || u, role, await hashPassword(password), permsFor(role, permissions)]);
        return pub(rows[0]);
    } catch (e) { if (e.code === '23505') throw bad('That username is already taken.', 409); throw e; }
}

/** patch: { displayName?, role?, active?, password?, permissions? }. Never leaves the system without an active admin. */
export async function updateUser(id, patch) {
    const client=await pool.connect();
    try {
    await client.query("begin");
    await client.query("lock table users in share row exclusive mode");
    const { rows } = await client.query('select * from users where id = $1', [id]);
    const cur = rows[0]; if (!cur) throw bad('User not found.', 404);
    const next = { role: patch.role ?? cur.role, active: patch.active ?? cur.active, name: patch.displayName ?? cur.display_name };
    if (!ROLES.includes(next.role)) throw bad('Role must be "admin", "manager" or "creator".');
    const perms = permsFor(next.role, patch.permissions ?? cur.permissions);
    if (typeof next.active !== 'boolean') throw bad('"active" must be true or false.');
    let hash = cur.password_hash;
    if (patch.password !== undefined) { const p = passwordProblem(patch.password); if (p) throw bad(p); hash = await hashPassword(patch.password); }
    if (cur.role === 'admin' && cur.active && (next.role !== 'admin' || !next.active)) {
        const n = (await client.query("select count(*)::int as n from users where role = 'admin' and active and id <> $1", [id])).rows[0].n;
        if (!n) throw bad('There must be at least one active admin.', 409);
    }
    await client.query('update users set display_name = $2, role = $3, active = $4, password_hash = $5, permissions = $6, session_version=session_version+1 where id = $1', [id, String(next.name).trim().slice(0, 80) || cur.username, next.role, next.active, hash, perms]);
    await client.query("commit");
    return pub({ ...cur, display_name: String(next.name).trim() || cur.username, role: next.role, active: next.active, permissions: perms });
    } catch(e){await client.query("rollback");throw e}finally{client.release()}

}

/** A user changing their own password. */
export async function changeOwnPassword(id, current, next) {
    const { rows } = await pool.query('select password_hash from users where id = $1', [id]);
    if (!rows[0] || !(await checkPassword(current ?? '', rows[0].password_hash))) throw bad('Current password is wrong.', 403);
    const p = passwordProblem(next); if (p) throw bad(p);
    const changed=await pool.query('update users set password_hash=$2,session_version=session_version+1 where id=$1 and password_hash=$3',[id,await hashPassword(next),rows[0].password_hash]);if(!changed.rowCount)throw bad('Account changed. Sign in again.',409);
}
