import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { openDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";

const origin = "http://localhost:3100";
test("CSRF tokens reject missing, forged and cross-session values while preserving signed webhook routing", async () => {
  const db = await openDatabase();
  try {
    const app = createApp(db);
    async function register(name: string) {
      const response = await request(app)
        .post("/api/auth/register")
        .set("Origin", origin)
        .send({
          name,
          email: `${name}@example.com`,
          password: "test-password-123",
          role: "client",
        })
        .expect(201);
      const cookie = response.headers["set-cookie"]
        .map((v: string) => v.split(";")[0])
        .join("; ");
      const csrf = response.headers["set-cookie"].find((v: string) =>
        v.startsWith("csrf="),
      );
      assert.match(csrf, /HttpOnly/);
      return { cookie, token: decodeURIComponent(csrf.split(";")[0].slice(5)) };
    }
    const first = await register("first");
    const second = await register("second");
    const logout = (cookie: string, token?: string) => {
      const req = request(app)
        .post("/api/auth/logout")
        .set("Origin", origin)
        .set("Cookie", cookie);
      return token === undefined ? req : req.set("X-CSRF-Token", token);
    };
    await logout(first.cookie).expect(403);
    await logout(first.cookie, "0".repeat(64)).expect(403);
    await logout(second.cookie, first.token).expect(403);
    await logout(first.cookie.split("; ")[0], first.token).expect(403);
    const refresh = await request(app)
      .get("/api/csrf")
      .set("Cookie", first.cookie)
      .expect(200);
    assert.equal(refresh.body.csrfToken, first.token);
    assert.equal(refresh.headers["cache-control"], "no-store");
    const relogin = await request(app)
      .post("/api/auth/login")
      .set("Origin", origin)
      .set("Cookie", first.cookie)
      .set("X-CSRF-Token", first.token)
      .send({ email: "first@example.com", password: "test-password-123" })
      .expect(200);
    const newCookies = relogin.headers["set-cookie"].map(
      (v: string) => v.split(";")[0],
    );
    const newToken = decodeURIComponent(
      newCookies.find((v: string) => v.startsWith("csrf="))!.slice(5),
    );
    await logout(newCookies[0] + "; csrf=" + first.token, first.token).expect(
      403,
    );
    await logout(newCookies.join("; "), newToken).expect(204);
    await logout(second.cookie, second.token).expect(204);
    // The webhook precedes session CSRF middleware and is validated by Stripe signatures.
    await request(app).post("/api/payments/webhook").send({}).expect(503);
  } finally {
    await db.close();
  }
});
