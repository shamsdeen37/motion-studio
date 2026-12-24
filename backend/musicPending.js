// Songs from people without "music_manage" wait here, off the public list, until someone with it approves them.
import * as S from './store.js';
import * as U from './users.js';

const ensure = () => S.pool.query(`create table if not exists music_pending (
  id text primary key, song jsonb not null, created_by int not null, created_at timestamptz not null default now())`);

export const hold = async (songs, userId) => {
  await ensure();
  for (const s of songs) await S.pool.query('insert into music_pending (id, song, created_by) values ($1,$2,$3) on conflict (id) do nothing', [s.id, JSON.stringify(s), userId]);
};

export function pendingRoutes(app, { auth, h, forward }) {
  app.get('/api/music-store/pending', auth, h(async (req, res) => {
    await ensure();
    const { rows } = await S.pool.query(`select p.song, u.username as by from music_pending p left join users u on u.id = p.created_by
      where $1::int is null or p.created_by = $1 order by p.created_at`, [U.can(req.user, 'music_manage') ? null : req.user.id]);
    res.json({ items: rows.map(r => ({ ...r.song, by: r.by })) });
  }));
  const decide = (approve) => [auth, h(async (req, res) => {
    if (!U.can(req.user, 'music_manage')) return res.status(403).json({ error: 'Only an admin can do this.' });
    await ensure();
    const { rows } = await S.pool.query('select song from music_pending where id = $1', [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'That song is no longer waiting.' });
    const change = approve ? { add: [rows[0].song] } : { remove: [req.params.id] };
    await forward(res, '/index', { method: 'POST', body: JSON.stringify(change), headers: {} });
    if (res.statusCode < 300) await S.pool.query('delete from music_pending where id = $1', [req.params.id]);
  })];
  app.post('/api/music-store/pending/:id/approve', ...decide(true));
  app.post('/api/music-store/pending/:id/reject', ...decide(false));
}
