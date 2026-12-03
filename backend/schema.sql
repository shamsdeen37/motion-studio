-- Run once:  npm run migrate   (or paste into the Neon SQL editor)
create table if not exists templates (
  id              text primary key check (id ~ '^[a-z0-9_-]{1,80}$'),
  name            text not null,
  category        text not null,
  festival        text,
  lang            text not null default 'en',
  tags            text[] not null default '{}',
  hook            text not null default '',
  thumb           text not null default '',
  duration        double precision not null,
  width           int not null,
  height          int not null,
  required_images int not null,
  featured        boolean not null default false,
  added           date not null default current_date,
  body            jsonb not null,            -- the full template JSON (layers, keyframes…)
  updated_at      timestamptz not null default now()
);

-- one row each: filter chips (languages / categories / festivals) and a version counter the browser cache checks
create table if not exists taxonomy (
  id   int primary key default 1 check (id = 1),
  data jsonb not null
);
create table if not exists catalog_state (
  id      int primary key default 1 check (id = 1),
  version bigint not null default 1
);
insert into catalog_state (id) values (1) on conflict do nothing;
insert into taxonomy (id, data) values (1, '{"languages":[{"id":"en","label":"English"},{"id":"ta","label":"தமிழ்"}],"categories":[],"festivals":[]}') on conflict do nothing;
