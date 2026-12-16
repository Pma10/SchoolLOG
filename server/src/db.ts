import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import pg from "pg";

// date(1082)는 JS Date가 아니라 'YYYY-MM-DD' 문자열로 읽는다.
pg.types.setTypeParser(1082, (v) => v);

export const createPool = (url: string) => new pg.Pool({ connectionString: url });
export type Pool = pg.Pool;

const dir = fileURLToPath(new URL("../migrations/", import.meta.url));

/** migrations/*.sql을 파일명 순으로 한 번씩 적용한다. */
export async function migrate(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    // 동시에 여러 프로세스가 마이그레이션하지 않도록 잠금
    await client.query("select pg_advisory_lock(7263001)");
    await client.query("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await client.query("select name from schema_migrations")).rows.map((r) => r.name),
    );
    for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
      if (done.has(file)) continue;
      await client.query("begin");
      try {
        await client.query(await readFile(dir + file, "utf8"));
        await client.query("insert into schema_migrations(name) values ($1)", [file]);
        await client.query("commit");
      } catch (e) {
        await client.query("rollback");
        throw e;
      }
    }
  } finally {
    await client.query("select pg_advisory_unlock(7263001)").catch(() => {});
    client.release();
  }
}
