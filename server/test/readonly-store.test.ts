import { test } from "node:test";
import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { openDatabase } from "../src/db.js";

test("snapshot writes and writer exclusion work when only the snapshot directory is writable", async () => {
  const data = join(process.cwd(), "data");
  await mkdir(data, { recursive: true });
  const parent = await mkdtemp(join(data, "readonly-parent-"));
  const store = join(parent, "snapshots");
  await mkdir(store);
  await chmod(parent, 0o555);
  let db: Awaited<ReturnType<typeof openDatabase>> | undefined;
  try {
    db = await openDatabase(store);
    await db.query("CREATE TABLE readonly_fixture (value TEXT)");
    await db.query("INSERT INTO readonly_fixture VALUES ($1)", ["persisted"]);
    await assert.rejects(openDatabase(store), /Database is in use/);
    await db.close();
    db = await openDatabase(store);
    assert.equal(
      (await db.query<{ value: string }>("SELECT value FROM readonly_fixture"))
        .rows[0].value,
      "persisted",
    );
  } finally {
    if (db && !db.closed) await db.close();
    await chmod(parent, 0o755);
    await rm(parent, { recursive: true, force: true });
  }
});
