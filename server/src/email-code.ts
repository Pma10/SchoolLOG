import { createHash, randomInt } from "node:crypto";
import type { Pool } from "./db";
import type { SendMail } from "./mail";
import { changeMail, codeMail, existsMail, resetMail, type Mail } from "./mail-templates";

const MINUTES = 10;
const TRIES = 5;
// 다시 보낸 것까지 센다. 메일 폭탄을 막고 발송 한도와 도메인 평판을 지킨다
const PER_ADDRESS = 5;
const PER_HOUR = 200;

type Purpose = "signup" | "reset" | "email";

const hashed = (code: string) => createHash("sha256").update(code).digest("hex");

export type SendResult = "sent" | "too-soon" | "failed";

async function issue(db: Pool, sendMail: SendMail, email: string, purpose: Purpose, mail: (code: string) => Mail): Promise<SendResult> {
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  await db.query("delete from email_codes where sent_at < now() - interval '1 hour'");
  await db.query("delete from mail_log where sent_at < now() - interval '1 hour'");
  // shortcut: 동시에 몰리면 몇 통 넘을 수 있다. 주소당 1분 간격은 아래 upsert가 지킨다
  const { rows: sent } = await db.query("select count(*)::int as total, count(*) filter (where email = $1)::int as mine from mail_log", [email]);
  if (sent[0].total >= PER_HOUR || sent[0].mine >= PER_ADDRESS) return "too-soon";
  // 1분 안에 다시 요청하면 아무것도 바뀌지 않는다 (메일 폭탄 방지)
  const stored = await db.query(
    `insert into email_codes(email, purpose, code_hash, expires_at) values ($1, $2, $3, now() + make_interval(mins => $4))
     on conflict (email, purpose) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = now()
     where email_codes.sent_at < now() - interval '60 seconds'`,
    [email, purpose, hashed(code), MINUTES],
  );
  if (!stored.rowCount) return "too-soon";
  await db.query("insert into mail_log(email) values ($1)", [email]);
  try {
    const m = mail(code);
    await sendMail(email, m.subject, m.text, m.html);
  } catch (e) {
    console.error("mail failed", e);
    await db.query("delete from email_codes where email = $1 and purpose = $2", [email, purpose]); // 바로 다시 시도할 수 있게
    return "failed";
  }
  return "sent";
}

/** 인증번호를 보낸다. 이미 가입한 주소면 화면에서는 티 내지 않고 안내 메일만 보낸다. */
export async function sendCode(db: Pool, sendMail: SendMail, email: string): Promise<SendResult> {
  const exists = (await db.query("select 1 from owners where email = $1 and username is not null", [email])).rowCount;
  return issue(db, sendMail, email, "signup", (code) => (exists ? existsMail() : codeMail(code, MINUTES)));
}

/** 비밀번호 재설정 번호를 보낸다. 가입하지 않은 주소면 응답은 같게 두고 메일을 보내지 않는다. */
export async function sendResetCode(db: Pool, sendMail: SendMail, email: string): Promise<SendResult> {
  const exists = (await db.query("select 1 from owners where email = $1 and username is not null", [email])).rowCount;
  if (!exists) return "sent";
  return issue(db, sendMail, email, "reset", (code) => resetMail(code, MINUTES));
}

/** 이메일 변경 번호를 보낸다. */
export async function sendChangeCode(db: Pool, sendMail: SendMail, email: string): Promise<SendResult> {
  return issue(db, sendMail, email, "email", (code) => changeMail(code, MINUTES));
}

/** 맞으면 true. 틀려도 시도 횟수는 올라가, 번호를 계속 찍어 볼 수 없다. */
export async function checkCode(db: Pool, email: string, code: string, purpose: Purpose = "signup"): Promise<boolean> {
  const { rows } = await db.query(
    "update email_codes set attempts = attempts + 1 where email = $1 and purpose = $2 and expires_at > now() and attempts < $3 returning code_hash",
    [email, purpose, TRIES],
  );
  return rows[0]?.code_hash === hashed(code);
}
