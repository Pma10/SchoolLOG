-- 1교시 시작 시각. 오늘 화면에서 지금 수업을 표시할 때 쓴다
alter table owners add column period_start text not null default '08:40';
