-- 자체 로그인. 로그인이 필수가 되어 익명 사용은 없어진다
alter table owners add column username text unique, add column password_hash text;

create table sessions (
  token_hash text primary key,
  owner_id uuid not null references owners(id) on delete cascade,
  expires_at timestamptz not null
);
create index sessions_owner on sessions(owner_id);

-- 익명 사용자는 더 이상 들어와 알림을 끌 수 없으니 알림 구독을 지운다 (일정·설정은 남긴다)
delete from push_subs where owner_id in (select id from owners where google_sub is null);
