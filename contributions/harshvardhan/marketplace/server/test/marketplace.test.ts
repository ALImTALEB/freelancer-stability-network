import { csrfAgent } from "./fixtures/csrf-agent.js";
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import Stripe from "stripe";
import { openDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";
import { calculateMatchScore } from "../src/matching.js";
const origin = "http://localhost:3100";
let db: Awaited<ReturnType<typeof openDatabase>>;
before(async () => {
  db = await openDatabase();
});
after(async () => {
  await db.close();
});
test("matching normalizes case, whitespace and duplicate skills, including empty input", () => {
  assert.deepEqual(
    calculateMatchScore(
      [" React ", "Node.js", "MongoDB", "react"],
      ["REACT", "Node.js", "Python"],
    ),
    {
      score: 67,
      matchedSkills: ["react", "node.js"],
      missingSkills: ["mongodb"],
    },
  );
  assert.equal(calculateMatchScore([], ["React"]).score, 0);
  assert.equal(calculateMatchScore(["C++"], ["C"]).score, 0);
});
test("marketplace lifecycle enforces participant privacy, hiring, completion, payments and reviews", async () => {
  const sdk = new Stripe("sk_test_fixture");
  let amount = 0,
    checkoutCalls = 0;
  sdk.accounts.retrieve = (async () => ({
    id: "acct_fixture",
    charges_enabled: true,
    payouts_enabled: true,
  })) as unknown as typeof sdk.accounts.retrieve;
  sdk.checkout.sessions.create = (async (
    p: Stripe.Checkout.SessionCreateParams,
  ) => {
    checkoutCalls++;
    amount = p.line_items![0].price_data!.unit_amount!;
    return {
      id: "cs_test_fixture",
      url: "https://checkout.stripe.com/c/pay/test_fixture",
      livemode: false,
    };
  }) as unknown as typeof sdk.checkout.sessions.create;
  const app = createApp(db, {
    stripe: sdk,
    webhookSecret: "whsec_fixture",
    rateLimit: 200,
  });
  async function register(role: string, name: string) {
    const agent = csrfAgent(app);
    const r = await agent
      .post("/api/auth/register")
      .set("Origin", origin)
      .send({
        name,
        email: name + "@example.com",
        password: "Strong-password-123",
        role,
      })
      .expect(201);
    return { agent, id: r.body.id };
  }
  const client = await register("client", "Owner"),
    other = await register("client", "Outsider"),
    freelancer = await register("freelancer", "Worker"),
    second = await register("freelancer", "Second");
  const project = await client.agent
    .post("/api/jobs")
    .set("Origin", origin)
    .send({
      title: "Secure React project",
      description: "Build a secure React application for our business.",
      requiredSkills: ["React", "TypeScript"],
      category: "Development",
      budget: 1250,
    })
    .expect(201);
  const jobId = project.body.id;
  await request(app)
    .post("/api/jobs/" + jobId + "/applications")
    .set("Origin", origin)
    .send({ coverLetter: "I have relevant experience for your project." })
    .expect(401);
  await other.agent.get("/api/jobs/" + jobId + "/matches").expect(403);
  await client.agent
    .post("/api/jobs/" + jobId + "/applications")
    .set("Origin", origin)
    .send({ coverLetter: "I have relevant experience for your project." })
    .expect(403);
  const letter = {
    coverLetter:
      "I have extensive experience building secure React applications.",
  };
  const application = (
    await freelancer.agent
      .post("/api/jobs/" + jobId + "/applications")
      .set("Origin", origin)
      .send(letter)
      .expect(201)
  ).body.id;
  await freelancer.agent
    .post("/api/jobs/" + jobId + "/applications")
    .set("Origin", origin)
    .send(letter)
    .expect(409);
  const secondApplication = (
    await second.agent
      .post("/api/jobs/" + jobId + "/applications")
      .set("Origin", origin)
      .send(letter)
      .expect(201)
  ).body.id;
  await other.agent.get("/api/jobs/" + jobId + "/applications").expect(403);
  const applicants = await client.agent
    .get("/api/jobs/" + jobId + "/applications")
    .expect(200);
  assert.equal(applicants.body.length, 2);
  assert.equal(applicants.body[0].email, undefined);
  await other.agent
    .post("/api/jobs/" + jobId + "/hire")
    .set("Origin", origin)
    .send({ applicationId: application })
    .expect(403);
  const conversation = (
    await freelancer.agent
      .post("/api/conversations")
      .set("Origin", origin)
      .send({ jobId })
      .expect(201)
  ).body.id;
  await other.agent.get("/api/conversations/" + conversation).expect(404);
  await other.agent
    .post("/api/messages")
    .set("Origin", origin)
    .send({ conversationId: conversation, content: "forbidden" })
    .expect(404);
  await freelancer.agent
    .post("/api/messages")
    .set("Origin", "https://evil.example")
    .send({ conversationId: conversation, content: "forbidden" })
    .expect(403);
  await freelancer.agent
    .post("/api/messages")
    .set("Origin", origin)
    .send({
      conversationId: conversation,
      content: "<script>alert(1)</script> Hello client",
    })
    .expect(201);
  const messages = await client.agent
    .get("/api/conversations/" + conversation)
    .expect(200);
  assert.equal(
    messages.body[0].content,
    "<script>alert(1)</script> Hello client",
  );
  assert.match(messages.headers["cache-control"], /no-store/);
  await freelancer.agent
    .post("/api/reviews")
    .set("Origin", origin)
    .send({ jobId, rating: 5, comment: "Excellent client!" })
    .expect(409);
  await client.agent
    .post("/api/jobs/" + jobId + "/hire")
    .set("Origin", origin)
    .send({ applicationId: application })
    .expect(200);
  await client.agent
    .post("/api/jobs/" + jobId + "/hire")
    .set("Origin", origin)
    .send({ applicationId: secondApplication })
    .expect(409);
  await freelancer.agent.get("/api/jobs/" + jobId).expect(200);
  await other.agent.get("/api/jobs/" + jobId).expect(403);
  await client.agent
    .delete("/api/jobs/" + jobId)
    .set("Origin", origin)
    .expect(409);
  await client.agent
    .put("/api/jobs/" + jobId)
    .set("Origin", origin)
    .send({
      title: "Changed secure project",
      description: "This should never change an accepted project budget.",
      requiredSkills: ["React"],
      category: "Development",
      budget: 1,
      status: "closed",
    })
    .expect(409);
  await second.agent
    .post("/api/jobs/" + jobId + "/complete")
    .set("Origin", origin)
    .send({})
    .expect(403);
  await other.agent
    .post("/api/payments")
    .set("Origin", origin)
    .send({ jobId })
    .expect(403);
  await client.agent
    .post("/api/payments")
    .set("Origin", origin)
    .send({ jobId, amount: 1 })
    .expect(400);
  await client.agent
    .post("/api/payments")
    .set("Origin", origin)
    .send({ jobId })
    .expect(409);
  await db.query(
    "INSERT INTO connected_accounts(user_id,stripe_account_id) VALUES ($1,$2)",
    [freelancer.id, "acct_fixture"],
  );
  const payment = await client.agent
    .post("/api/payments")
    .set("Origin", origin)
    .send({ jobId })
    .expect(201);
  assert.equal(amount, 125000);
  assert.equal(checkoutCalls, 1);
  await other.agent.get("/api/payments/" + payment.body.id).expect(404);
  await freelancer.agent.get("/api/payments/" + payment.body.id).expect(200);
  const payload = (cents: number) =>
    JSON.stringify({
      id: "evt_fixture",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_fixture",
          metadata: { paymentId: payment.body.id },
          amount_total: cents,
          currency: "usd",
          payment_status: "paid",
          livemode: false,
        },
      },
    });
  await request(app)
    .post("/api/payments/webhook")
    .set("Content-Type", "application/json")
    .set("stripe-signature", "invalid")
    .send(payload(125000))
    .expect(400);
  async function webhook(cents: number) {
    const body = payload(cents);
    return request(app)
      .post("/api/payments/webhook")
      .set("Content-Type", "application/json")
      .set(
        "stripe-signature",
        sdk.webhooks.generateTestHeaderString({
          payload: body,
          secret: "whsec_fixture",
        }),
      )
      .send(body);
  }
  await webhook(1).then((r) => assert.equal(r.status, 200));
  assert.equal(
    (await freelancer.agent.get("/api/payments/" + payment.body.id)).body
      .status,
    "pending",
  );
  await webhook(125000).then((r) => assert.equal(r.status, 200));
  await webhook(125000).then((r) => assert.equal(r.status, 200));
  assert.equal(
    (await freelancer.agent.get("/api/payments/" + payment.body.id)).body
      .status,
    "paid",
  );
  await client.agent
    .post("/api/payments")
    .set("Origin", origin)
    .send({ jobId })
    .expect(409);
  await client.agent
    .post("/api/jobs/" + jobId + "/complete")
    .set("Origin", origin)
    .send({})
    .expect(200);
  await other.agent
    .post("/api/reviews")
    .set("Origin", origin)
    .send({ jobId, rating: 5, comment: "Fake review" })
    .expect(403);
  await client.agent
    .post("/api/reviews")
    .set("Origin", origin)
    .send({ jobId, rating: 6, comment: "Invalid rating" })
    .expect(400);
  await client.agent
    .post("/api/reviews")
    .set("Origin", origin)
    .send({ jobId, rating: 5, comment: "Excellent delivery!" })
    .expect(201);
  await client.agent
    .post("/api/reviews")
    .set("Origin", origin)
    .send({ jobId, rating: 5, comment: "Duplicate review" })
    .expect(409);
  await freelancer.agent
    .post("/api/reviews")
    .set("Origin", origin)
    .send({ jobId, rating: 4, comment: "Great communication." })
    .expect(201);
  const reviews = await client.agent
    .get("/api/users/" + freelancer.id + "/reviews")
    .expect(200);
  assert.equal(reviews.body.average, 5);
  assert.equal(reviews.body.count, 1);
  await other.agent.get("/api/admin/reports").expect(403);
  await freelancer.agent
    .post("/api/reports")
    .set("Origin", origin)
    .send({ jobId, reason: "This is a test moderation report." })
    .expect(201);
  const adminApp = createApp(db, { adminUserIds: [client.id] });
  const admin = csrfAgent(adminApp);
  await admin
    .post("/api/auth/login")
    .set("Origin", origin)
    .send({ email: "Owner@example.com", password: "Strong-password-123" })
    .expect(200);
  await admin.get("/api/admin/reports").expect(200);
  await admin
    .post("/api/admin/jobs/" + jobId + "/moderate")
    .set("Origin", origin)
    .send({ hidden: true })
    .expect(200);
  const missingStripe = createApp(db);
  const noStripe = csrfAgent(missingStripe);
  await noStripe
    .post("/api/auth/login")
    .set("Origin", origin)
    .send({ email: "Worker@example.com", password: "Strong-password-123" })
    .expect(200);
  await noStripe
    .post("/api/connect/onboard")
    .set("Origin", origin)
    .send({})
    .expect(503);
});
