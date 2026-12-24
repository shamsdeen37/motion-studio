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
  updated_at      timestamptz not null default now(),
  status          text not null default 'approved' check (status in ('draft','review','approved')),  -- 'draft' = creator's work in progress, 'review' = waiting for an admin, 'approved' = live
  created_by      int                         -- users.id of the author (null = imported)
);
-- existing databases: adds the column; templates that are already live stay live ('approved')
alter table templates add column if not exists status text not null default 'approved';
alter table templates add column if not exists created_by int;
alter table templates drop constraint if exists templates_status_check;
alter table templates add constraint templates_status_check check (status in ('draft','review','approved'));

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

-- accounts: admins (full control) and creators (their own templates). The server also creates this table on start.
create table if not exists users (
  id            serial primary key,
  username      text not null unique check (username ~ '^[a-z0-9][a-z0-9_.-]{2,31}$'),
  display_name  text not null default '',
  role          text not null check (role in ('admin','manager','creator')),
  password_hash text not null,
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  last_login    timestamptz
);
alter table users add column if not exists permissions text[] not null default '{}';
alter table users drop constraint if exists users_role_check, add constraint users_role_check check (role in ('admin','manager','creator'));

-- music + sound-effect library (the server also creates this table on start). Files are in external storage (Cloudinary / S3-compatible); only metadata and the file URL are here.
create table if not exists audio_library (
  id          text primary key check (id ~ '^[a-z0-9_-]{1,80}$'),
  name        text not null,
  kind        text not null default 'music' check (kind in ('music','sfx')),
  mood        text not null default '',
  tags        text[] not null default '{}',
  bpm         int,
  duration    double precision not null,
  storage     text not null,
  ref         text not null unique,
  url         text not null,
  mime        text not null,
  size        int not null,
  license     text not null check (length(license) > 0),
  source_url  text not null default '',
  beats       jsonb not null default '[]',
  active      boolean not null default true,
  created_by  int,
  created_at  timestamptz not null default now()
);
