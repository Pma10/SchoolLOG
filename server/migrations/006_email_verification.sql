-- 가입 전 이메일 인증번호. 주소마다 가장 최근 것 하나만 둔다
create table email_codes (
  email text primary key,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  sent_at timestamptz not null default now()
);

-- 이메일 하나에 아이디 계정 하나
create unique index owners_account_email on owners (email) where username is not null;
