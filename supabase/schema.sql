-- StudyRemind — Supabase хүснэгтүүд
-- Supabase → SQL Editor → New query → энэ файлыг бүтнээр нь хуулж буулгаад Run дарна.
-- Хүснэгт бүр ижил бүтэцтэй: id, хэрэглэгчийн id, бичлэг бүхэлдээ (jsonb), шинэчилсэн огноо.
-- RLS асаалттай, policy байхгүй: зөвхөн сервер (service_role түлхүүр) уншиж, бичнэ.

create table if not exists public.users (
  id text primary key,
  user_id text,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists users_user_id_idx on public.users (user_id);
alter table public.users enable row level security;

create table if not exists public.tasks (
  id text primary key,
  user_id text,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists tasks_user_id_idx on public.tasks (user_id);
alter table public.tasks enable row level security;

create table if not exists public.sources (
  id text primary key,
  user_id text,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists sources_user_id_idx on public.sources (user_id);
alter table public.sources enable row level security;

create table if not exists public.settings (
  id text primary key,
  user_id text,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists settings_user_id_idx on public.settings (user_id);
alter table public.settings enable row level security;

create table if not exists public.notifications (
  id text primary key,
  user_id text,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists notifications_user_id_idx on public.notifications (user_id);
alter table public.notifications enable row level security;

create table if not exists public.classes (
  id text primary key,
  user_id text,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists classes_user_id_idx on public.classes (user_id);
alter table public.classes enable row level security;

-- 2026 оноос шинэ Supabase төслүүд хүснэгтийг автоматаар нээдэггүй тул серверийн түлхүүрт эрх өгнө (42501 алдаанаас сэргийлнэ)
grant usage on schema public to service_role;
grant select, insert, update, delete on public.users, public.tasks, public.sources, public.settings, public.notifications, public.classes to service_role;
