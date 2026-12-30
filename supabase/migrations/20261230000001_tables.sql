-- Fanchat tables. Apps never write to these directly: every change goes through the functions in the next file.
create schema if not exists private;

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  handle text not null unique check (handle ~ '^[a-z0-9_.]{3,24}$'),
  role text not null check (role in ('host', 'fan')),
  topic text not null default '' check (char_length(topic) <= 30),
  bio text not null default '' check (char_length(bio) <= 160),
  photo text not null default '',
  color int not null default 0,
  terms text not null, terms_at timestamptz not null default now(),
  is_staff boolean not null default false,      -- can review reports. Set only from the Supabase dashboard.
  suspended_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.lines (
  host_id uuid primary key references public.profiles on delete cascade,
  live boolean not null default false, auto boolean not null default true, accepting boolean not null default true,
  served int not null default 0, session_served int not null default 0,
  next_at timestamptz,                          -- when the next fan is called automatically
  seen_at timestamptz not null default now()    -- last sign of life from a live host
);
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.lines on delete cascade,
  fan_id uuid not null references public.profiles on delete cascade,
  question text not null default '' check (char_length(question) <= 140),
  position double precision not null, misses int not null default 0, alerted int not null default 0,
  joined_at timestamptz not null default now(),
  unique (host_id, fan_id)
);
create index on public.entries (host_id, position);
create index on public.entries (fan_id);
create table public.calls (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles on delete cascade,
  fan_id uuid not null references public.profiles on delete cascade,
  question text not null default '', misses int not null default 0,
  phase text not null default 'ringing' check (phase in ('ringing', 'connecting', 'live', 'ended')),
  until timestamptz not null, host_ready boolean not null default false, fan_ready boolean not null default false,
  host_beat timestamptz not null default now(), fan_beat timestamptz not null default now(),
  photo_ok boolean not null default false,      -- the countdown finished, so a photo may be saved
  created_at timestamptz not null default now(), ended_at timestamptz
);
create unique index calls_host_active on public.calls (host_id) where phase <> 'ended';
create unique index calls_fan_active on public.calls (fan_id) where phase <> 'ended';
create index on public.calls (ended_at) where phase = 'ended';
create table public.moments (
  id uuid primary key,                          -- same id as the call
  host_id uuid not null references public.profiles on delete cascade,
  fan_id uuid not null references public.profiles on delete cascade,
  question text not null default '', at timestamptz not null default now(),
  host_frame text, fan_frame text,              -- 'own' (their camera) or 'peer' (as the other person saw them)
  host_sent boolean not null default false, fan_sent boolean not null default false, ready boolean not null default false
);
create index on public.moments (host_id, at desc);
create index on public.moments (fan_id, at desc);
create table public.notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  about uuid references public.profiles on delete cascade,
  type text not null, title text not null, body text not null, link text not null default '',
  at timestamptz not null default now(), read boolean not null default false
);
create index on public.notices (user_id, at desc);
create index on public.notices (about);
create table public.blocks (
  blocker uuid not null references public.profiles on delete cascade,
  blocked uuid not null references public.profiles on delete cascade,
  at timestamptz not null default now(), primary key (blocker, blocked), check (blocker <> blocked)
);
create index on public.blocks (blocked);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  by uuid references public.profiles on delete set null,
  about uuid not null,                          -- no link on purpose: the safety record outlives a deleted account
  name text not null, handle text not null, reason text not null check (reason in ('child', 'sexual', 'abuse', 'impersonation', 'spam', 'other')),
  details text not null default '', question text not null default '', during_call boolean not null default false,
  at timestamptz not null default now(), closed_at timestamptz, outcome text
);
create index on public.reports (about);
create index on public.reports (by);
create table public.push_tokens (
  token text primary key, user_id uuid not null references public.profiles on delete cascade, at timestamptz not null default now()
);
create index on public.push_tokens (user_id);

-- Locked by default: with row security on and no policies, the app cannot read or write any of these directly.
do $$ declare t text; begin
  foreach t in array array['profiles','lines','entries','calls','moments','notices','blocks','reports','push_tokens'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
revoke all on schema private from public, anon, authenticated;
