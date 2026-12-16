import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app";
import { requireOwner, type Env } from "../owner";

const subSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({ p256dh: z.string().min(1), auth: z.string().min(1) }),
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
       on conflict (endpoint) do update set owner_id = excluded.owner_id, keys = excluded.keys`,
      [s.endpoint, c.get("owner").id, JSON.stringify(s.keys)],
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
