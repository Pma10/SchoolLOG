create table owners (
  id uuid primary key default gen_random_uuid(),
  google_sub text unique,
  email text,
  school_office text,
  school_code text,
  school_name text,
  school_kind text,
  grade int,
  class_nm text,
  allergies int[] not null default '{}',
  allergy_hide boolean not null default false,
  meal_time text,
  remind_time text not null default '19:00',
  created_at timestamptz not null default now()
);

create table push_subs (
  endpoint text primary key,
  owner_id uuid not null references owners(id) on delete cascade,
  keys jsonb not null
);
create index push_subs_owner on push_subs(owner_id);

create table events (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references owners(id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('수행평가','시험','과제','기타')),
  subject text not null default '',
  title text not null,
  memo text not null default '',
  remind_days_before int,
  created_at timestamptz not null default now()
);
create index events_owner_date on events(owner_id, date);

create table timetable_overrides (
  owner_id uuid not null references owners(id) on delete cascade,
  weekday int not null,
  period int not null,
  subject text not null,
  primary key (owner_id, weekday, period)
);

create table neis_cache (
  key text primary key,
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);

create table sent_log (
  owner_id uuid not null references owners(id) on delete cascade,
  kind text not null,
  key text not null,
  sent_on date not null,
  primary key (owner_id, kind, key, sent_on)
);
