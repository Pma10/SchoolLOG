import { useState } from "react";
import { api } from "../api";
import { outbox } from "../lib/outbox";
import { ask, toast } from "../lib/toast";
import { useMe } from "../me";
import { KINDS, type Event, type Kind } from "../types";

const REMINDS: [string, number | null][] = [["없음", null], ["당일", 0], ["1일 전", 1], ["2일 전", 2], ["1주 전", 7]];

type Props = {
  date: string;
  event?: Event;
  draft?: { kind?: Kind; subject?: string; title?: string };
  onSaved: () => void;
  onCancel: () => void;
};

export default function EventForm({ date, event, draft, onSaved, onCancel }: Props) {
  const { me } = useMe();
  const [kind, setKind] = useState<Kind>(event?.kind ?? draft?.kind ?? "수행평가");
  const [day, setDay] = useState(event?.date ?? date);
  const [subject, setSubject] = useState(event?.subject ?? draft?.subject ?? "");
  const [title, setTitle] = useState(event?.title ?? draft?.title ?? "");
  const [memo, setMemo] = useState(event?.memo ?? "");
  const [remind, setRemind] = useState<number | null>(event ? event.remindDaysBefore : 1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
      onSaved();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const json = { date: day, kind, subject: subject.trim(), title: title.trim(), memo, remindDaysBefore: remind };
    run(async () => {
      if (event) return api(`/api/events/${event.id}`, { method: "PATCH", json });
      try {
        await api("/api/events", { method: "POST", json });
      } catch (err) {
        if (!(err instanceof TypeError)) throw err;
        outbox.add(me.id, json);
        dispatchEvent(new Event("sl:outbox"));
        toast("지금은 오프라인이에요. 연결되면 저장할게요");
      }
    });
  };

  return (
    <form className="stack" onSubmit={save} style={{ gap: 14 }}>
      <div className="chips" role="radiogroup" aria-label="종류">
        {KINDS.map((k) => (
          <button type="button" key={k} role="radio" aria-checked={kind === k} className={"chip" + (kind === k ? " on" : "")} onClick={() => setKind(k)}>
            <span className={"dot " + k} style={{ marginRight: 6 }} />{k}
          </button>
        ))}
      </div>
      <label className="field">
        <span className="label">제목</span>
        <input className="input" value={title} maxLength={100} placeholder="예: 미적분 서술형" onChange={(e) => setTitle(e.target.value)} required autoFocus={!event} />
      </label>
      <div className="searchbar">
        <label className="field" style={{ flex: 1 }}>
          <span className="label">과목</span>
          <input className="input" value={subject} maxLength={50} placeholder="수학" onChange={(e) => setSubject(e.target.value)} />
        </label>
        <label className="field" style={{ flex: 1 }}>
          <span className="label">날짜</span>
          <input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value)} required />
        </label>
      </div>
      <label className="field">
        <span className="label">메모</span>
        <textarea className="input" value={memo} maxLength={1000} placeholder="준비물, 범위 등" onChange={(e) => setMemo(e.target.value)} />
      </label>
      <div className="field">
        <span className="label">알림</span>
        <div className="chips" role="radiogroup" aria-label="알림">
          {REMINDS.map(([label, v]) => (
            <button type="button" key={label} role="radio" aria-checked={remind === v} className={"chip" + (remind === v ? " on" : "")} onClick={() => setRemind(v)}>{label}</button>
          ))}
        </div>
        <span className="muted small">알림 시각은 설정에서 바꿀 수 있어요.</span>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary block" disabled={busy || !title.trim() || !day}>{event ? "저장" : "추가"}</button>
      <div className="row">
        <button type="button" className="btn ghost" onClick={onCancel}>취소</button>
        {event && (
          <button type="button" className="btn danger ghost" disabled={busy} onClick={async () => (await ask("이 일정을 삭제할까요?", "삭제", true)) && run(() => api(`/api/events/${event.id}`, { method: "DELETE" }))}>
            삭제
          </button>
        )}
      </div>
    </form>
  );
}
