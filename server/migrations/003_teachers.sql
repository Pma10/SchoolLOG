-- 나이스 시간표에는 선생님 이름이 없어, 과목별로 사용자가 적어 둔다
alter table owners add column teachers jsonb not null default '{}';
