import request from "supertest";
import type { Express } from "express";
// Model browser handling: retain cookies and send the token issued at login.
export function csrfAgent(app: Express) {
  const agent = request.agent(app);
  agent.on("response", (response) => {
    const cookies = response.headers["set-cookie"] || [];
    for (const cookie of Array.isArray(cookies) ? cookies : [cookies]) {
      if (cookie.startsWith("csrf=")) {
        agent.set(
          "X-CSRF-Token",
          decodeURIComponent(cookie.split(";")[0].slice(5)),
        );
      }
    }
  });
  return agent;
}
