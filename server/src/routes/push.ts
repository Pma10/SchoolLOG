import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app";
import { requireOwner, type Env } from "../owner";

// 서버가 이 주소로 요청을 보내므로, 브라우저들이 실제로 쓰는 알림 서비스만 받는다 (내부망·남의 서버 요청 방지)
const PUSH_HOSTS = ["fcm.googleapis.com", "android.googleapis.com", ".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com"];
const isPushService = (url: string) => {
  if (!URL.canParse(url)) return false;
  const u = new URL(url);
  return u.protocol === "https:" && !u.port && PUSH_HOSTS.some((h) => (h.startsWith(".") ? u.hostname.endsWith(h) : u.hostname === h));
};
const MAX_DEVICES = 10;

const subSchema = z.object({
  endpoint: z.string().max(1000).url().refine(isPushService, "지원하지 않는 알림 주소예요"),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

export function pushRoutes(deps: AppDeps) {
  const r = new Hono<Env>();
  r.use("/push", requireOwner(deps));
  r.use("/push/*", requireOwner(deps));

  r.get("/push/key", (c) => c.json({ publicKey: deps.vapidPublicKey }));

  r.put("/push", async (c) => {
    const s = subSchema.parse(await c.req.json());
    await deps.db.query(
      `insert into push_subs(endpoint, owner_id, keys) values ($1,$2,$3)
       on conflict (endpoint) do update set owner_id = excluded.owner_id, keys = excluded.keys, created_at = now()`,
      [s.endpoint, c.get("owner").id, JSON.stringify(s.keys)],
    );
    await deps.db.query(
      "delete from push_subs where endpoint in (select endpoint from push_subs where owner_id = $1 order by created_at desc offset $2)",
      [c.get("owner").id, MAX_DEVICES],
    );
    return c.json({ ok: true });
  });

  r.delete("/push", async (c) => {
    const { endpoint } = z.object({ endpoint: z.string() }).parse(await c.req.json());
    await deps.db.query("delete from push_subs where endpoint = $1 and owner_id = $2", [endpoint, c.get("owner").id]);
    return c.json({ ok: true });
  });

  return r;
}
