alter table owners add column tt_alert boolean not null default true;

-- 반·날짜별로 마지막으로 알린(또는 처음 본) 시간표. 새로 받은 것과 비교해 변동을 찾는다
create table tt_snapshot (
  class_key text not null,
  date date not null,
  periods jsonb not null,
  primary key (class_key, date)
);
