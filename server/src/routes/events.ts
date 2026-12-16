import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app";
import { requireOwner, type Env } from "../owner";
import { dateStr, parseRange } from "./range";

export type Event = {
  id: string;
  date: string;
  kind: "수행평가" | "시험" | "과제" | "기타";
  subject: string;
  title: string;
  memo: string;
  remindDaysBefore: number | null;
};

export const toEvent = (r: Record<string, any>): Event => ({
  id: r.id,
  date: r.date,
  kind: r.kind,
  subject: r.subject,
  title: r.title,
  memo: r.memo,
  remindDaysBefore: r.remind_days_before,
});

const createSchema = z.object({
  date: dateStr,
  kind: z.enum(["수행평가", "시험", "과제", "기타"]),
  subject: z.string().max(50).default(""),
  title: z.string().trim().min(1, "제목을 입력해주세요").max(100),
  memo: z.string().max(1000).default(""),
  remindDaysBefore: z.number().int().min(0).max(30).nullable().default(null),
});

const COLUMNS = { date: "date", kind: "kind", subject: "subject", title: "title", memo: "memo", remindDaysBefore: "remind_days_before" } as const;

export function eventRoutes(deps: AppDeps) {
  const r = new Hono<Env>();
  r.use("/events/*", requireOwner(deps));
  r.use("/events", requireOwner(deps));

  r.get("/events", async (c) => {
    const { from, to } = parseRange(c.req.query());
    const { rows } = await deps.db.query(
      "select * from events where owner_id = $1 and date between $2 and $3 order by date, created_at",
      [c.get("owner").id, from, to],
    );
    return c.json(rows.map(toEvent));
  });

  r.post("/events", async (c) => {
    const e = createSchema.parse(await c.req.json());
    const { rows } = await deps.db.query(
      `insert into events(owner_id, date, kind, subject, title, memo, remind_days_before)
       values ($1,$2,$3,$4,$5,$6,$7) returning *`,
      [c.get("owner").id, e.date, e.kind, e.subject, e.title, e.memo, e.remindDaysBefore],
    );
    return c.json(toEvent(rows[0]), 201);
  });

  r.patch("/events/:id", async (c) => {
    const id = z.string().uuid().safeParse(c.req.param("id"));
    if (!id.success) return c.json({ error: "일정을 찾을 수 없어요" }, 404);
    const body = createSchema.partial().strict().parse(await c.req.json());
    const sets = Object.entries(body).filter(([, v]) => v !== undefined);
    if (!sets.length) return c.json({ error: "바꿀 내용이 없어요" }, 400);
    const { rows } = await deps.db.query(
      `update events set ${sets.map(([k], i) => `${COLUMNS[k as keyof typeof COLUMNS]} = $${i + 3}`).join(", ")}
       where id = $1 and owner_id = $2 returning *`,
      [id.data, c.get("owner").id, ...sets.map(([, v]) => v)],
    );
    return rows[0] ? c.json(toEvent(rows[0])) : c.json({ error: "일정을 찾을 수 없어요" }, 404);
  });

  r.delete("/events/:id", async (c) => {
    const id = z.string().uuid().safeParse(c.req.param("id"));
    const res = id.success
      ? await deps.db.query("delete from events where id = $1 and owner_id = $2", [id.data, c.get("owner").id])
      : { rowCount: 0 };
    return res.rowCount ? c.body(null, 204) : c.json({ error: "일정을 찾을 수 없어요" }, 404);
  });

  return r;
}
