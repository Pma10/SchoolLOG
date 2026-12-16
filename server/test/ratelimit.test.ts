import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { rateLimit } from "../src/ratelimit";

describe("rateLimit", () => {
  it("Cloudflare 뒤에서는 CF-Connecting-IP로 센다 (X-Forwarded-For를 지어내도 못 피한다)", async () => {
    const app = new Hono().get("/", rateLimit(1, 60_000), (c) => c.text("ok"));
    const hit = (fake: string) =>
      app.request("/", { headers: { "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": `${fake}, 203.0.113.7` } });
    expect((await hit("198.51.100.1")).status).toBe(200);
    expect((await hit("198.51.100.2")).status).toBe(429);
  });
});
