export type IcsEvent = { id: string; date: string; kind: string; subject: string; title: string; memo: string; createdAt: Date };

const day = (d: Date) => d.toISOString().slice(0, 10).replaceAll("-", "");
const esc = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** RFC 5545: 한 줄은 75바이트까지. 넘으면 글자를 쪼개지 않고 다음 줄에 공백으로 이어 쓴다. */
function fold(line: string): string {
  let out = "";
  let size = 0;
  for (const ch of line) {
    const n = Buffer.byteLength(ch);
    if (size + n > 75) {
      out += "\r\n ";
      size = 1;
    }
    out += ch;
    size += n;
  }
  return out;
}

/** 내 일정을 캘린더 앱이 구독하는 iCalendar 문서로. 모두 종일 일정이다. */
export function toIcs(events: IcsEvent[]): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SchoolLOG//KO", "X-WR-CALNAME:SchoolLOG"];
  for (const e of events) {
    const next = new Date(`${e.date}T00:00:00Z`);
    next.setUTCDate(next.getUTCDate() + 1);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.id}@schoollog`,
      `DTSTAMP:${day(e.createdAt)}T${e.createdAt.toISOString().slice(11, 19).replaceAll(":", "")}Z`,
      `DTSTART;VALUE=DATE:${e.date.replaceAll("-", "")}`,
      `DTEND;VALUE=DATE:${day(next)}`,
      `SUMMARY:${esc(`[${e.kind}] ${[e.subject, e.title].filter(Boolean).join(" ")}`)}`,
      ...(e.memo ? [`DESCRIPTION:${esc(e.memo)}`] : []),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
