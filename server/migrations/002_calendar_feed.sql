-- 캘린더 구독 링크의 비밀값. 새 링크를 만들면 바뀌고, 계정을 지우면 함께 사라진다.
alter table owners add column cal_token text unique;
