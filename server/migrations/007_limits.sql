-- 인증 메일 발송 기록. 다시 보낸 것까지 세어 상한을 둔다 (1시간 지난 행은 지운다)
create table mail_log (
  email text not null,
  sent_at timestamptz not null default now()
);

-- 계정당 알림 구독 수를 제한할 때 오래된 것부터 지운다
alter table push_subs add column created_at timestamptz not null default now();
