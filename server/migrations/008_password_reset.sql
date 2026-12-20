-- 비밀번호 재설정 번호는 가입 인증번호와 따로 둔다
alter table email_codes add column purpose text not null default 'signup';
alter table email_codes drop constraint email_codes_pkey;
alter table email_codes add primary key (email, purpose);
