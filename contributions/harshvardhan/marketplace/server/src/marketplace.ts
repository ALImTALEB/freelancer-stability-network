import { type Express, type RequestHandler } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import Stripe from "stripe";
import type { Database } from "./db.js";
import { HttpError } from "./errors.js";
import { calculateMatchScore } from "./matching.js";
export type MarketplaceOptions = {
  stripe?: Stripe;
  webhookSecret?: string;
  adminUserIds?: string[];
};
type Job = {
  id: string;
  client_id: string;
  freelancer_id: string | null;
  status: string;
  hidden: boolean;
  title: string;
  budget: string;
  required_skills: string[];
};
const id = z.uuid();
export function paymentWebhook(
  db: Database,
  stripe?: Stripe,
  secret?: string,
): RequestHandler {
  return async (req, res, next) => {
    try {
      if (!stripe || !secret)
        throw new HttpError(503, "Stripe test payments are not configured");
      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(
          req.body,
          req.get("stripe-signature") || "",
          secret,
        );
      } catch {
        throw new HttpError(400, "Invalid webhook signature");
      }
      if (
        [
          "checkout.session.completed",
          "checkout.session.async_payment_succeeded",
          "checkout.session.expired",
        ].includes(event.type)
      ) {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.livemode)
          throw new HttpError(400, "Only test payments are supported");
        if (session.payment_status === "paid") {
          await db.query(
            `UPDATE payments SET status='paid',stripe_session_id=$2 WHERE id=$1 AND (stripe_session_id=$2 OR stripe_session_id IS NULL) AND amount_cents=$3 AND $4='usd'`,
            [
              session.metadata?.paymentId || null,
              session.id,
              session.amount_total,
              session.currency,
            ],
          );
        } else if (event.type === "checkout.session.expired") {
          await db.query(
            `UPDATE payments SET status='expired' WHERE stripe_session_id=$1 AND status='pending'`,
            [session.id],
          );
        }
      }
      res.json({ received: true });
    } catch (error) {
      next(error);
    }
  };
}
export function marketplaceRoutes(
  app: Express,
  db: Database,
  auth: RequestHandler,
  origin: string,
  options: MarketplaceOptions,
) {
  const stripe = options.stripe;
  const admin = new Set((options.adminUserIds || []).map((v) => v.trim()));
  const freelancer: RequestHandler = (_req, res, next) => {
    if (res.locals.user.role !== "freelancer")
      throw new HttpError(403, "Only freelancers can perform this action");
    next();
  };
  const administrator: RequestHandler = (_req, res, next) => {
    if (!admin.has(res.locals.user.id))
      throw new HttpError(403, "Administrator access required");
    next();
  };
  async function job(jobId: unknown) {
    const row = (
      await db.query<Job>("SELECT * FROM jobs WHERE id=$1", [id.parse(jobId)])
    ).rows[0];
    if (!row) throw new HttpError(404, "Project not found");
    return row;
  }
  const conflict = (message: string) => new HttpError(409, message);
  const requireStripe = () => {
    if (!stripe || !options.webhookSecret)
      throw new HttpError(
        503,
        "Stripe test payments are not configured. See docs/PAYMENTS.md",
      );
    return stripe;
  };
  app.get("/api/workspace", auth, async (_req, res) => {
    const u = res.locals.user;
    const jobs = await db.query(
      `SELECT j.id,j.title,j.status,j.budget::float8 AS budget,j.client_id AS "clientId",j.freelancer_id AS "freelancerId",j.completed_at AS "completedAt",c.name AS "clientName",f.name AS "freelancerName",p.status AS "paymentStatus" FROM jobs j JOIN users c ON c.id=j.client_id LEFT JOIN users f ON f.id=j.freelancer_id LEFT JOIN payments p ON p.job_id=j.id WHERE j.client_id=$1 OR j.freelancer_id=$1 ORDER BY j.created_at DESC LIMIT 100`,
      [u.id],
    );
    const applications = await db.query(
      `SELECT a.id,a.job_id AS "jobId",j.title,a.status,a.cover_letter AS "coverLetter",a.created_at AS "createdAt" FROM applications a JOIN jobs j ON j.id=a.job_id WHERE a.freelancer_id=$1 ORDER BY a.created_at DESC LIMIT 100`,
      [u.id],
    );
    res.json({
      jobs: jobs.rows,
      applications: applications.rows,
      paymentsEnabled: !!stripe && !!options.webhookSecret,
      isAdmin: admin.has(u.id),
    });
  });
  app.get("/api/recommendations", auth, freelancer, async (_req, res) => {
    const rows = (
      await db.query<{
        id: string;
        title: string;
        requiredSkills: string[];
        budget: number;
      }>(
        `SELECT id,title,required_skills AS "requiredSkills",budget::float8 AS budget FROM jobs WHERE status='open' AND hidden=false ORDER BY created_at DESC LIMIT 200`,
      )
    ).rows;
    res.json(
      rows
        .map((j) => ({
          ...j,
          ...calculateMatchScore(j.requiredSkills, res.locals.user.skills),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 20),
    );
  });
  app.get("/api/jobs/:id/matches", auth, async (req, res) => {
    const j = await job(req.params.id),
      u = res.locals.user;
    if (u.role === "freelancer") {
      if (j.hidden || (j.status !== "open" && j.freelancer_id !== u.id))
        throw new HttpError(403, "Project is unavailable");
      return res.json(calculateMatchScore(j.required_skills, u.skills));
    }
    if (j.client_id !== u.id)
      throw new HttpError(
        403,
        "Only the project owner can view freelancer matches",
      );
    const users = (
      await db.query<{ id: string; name: string; skills: string[] }>(
        `SELECT id,name,skills FROM users WHERE role='freelancer' ORDER BY created_at DESC LIMIT 200`,
      )
    ).rows;
    res.json(
      users
        .map((f) => ({
          ...f,
          ...calculateMatchScore(j.required_skills, f.skills),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 30),
    );
  });
  app.post("/api/jobs/:id/applications", auth, freelancer, async (req, res) => {
    const body = z
      .object({ coverLetter: z.string().trim().min(20).max(3000) })
      .strict()
      .parse(req.body);
    const j = await job(req.params.id);
    if (j.status !== "open" || j.hidden)
      throw conflict("This project is not accepting applications");
    try {
      const applicationId = randomUUID();
      const inserted = await db.query(
        `INSERT INTO applications(id,job_id,freelancer_id,cover_letter) SELECT $1,id,$3,$4 FROM jobs WHERE id=$2 AND status='open' AND hidden=false RETURNING id`,
        [applicationId, j.id, res.locals.user.id, body.coverLetter],
      );
      if (!inserted.rows.length)
        throw conflict("This project is not accepting applications");
      res.status(201).json({ id: applicationId });
    } catch (e) {
      if ((e as { code: string }).code === "23505")
        throw conflict("You have already applied");
      throw e;
    }
  });
  app.get("/api/jobs/:id/applications", auth, async (req, res) => {
    const j = await job(req.params.id);
    if (j.client_id !== res.locals.user.id)
      throw new HttpError(403, "Only the owner can view applicants");
    const rows = (
      await db.query<{ skills: string[] }>(
        `SELECT a.id,a.freelancer_id AS "freelancerId",a.status,a.cover_letter AS "coverLetter",u.name,u.bio,u.skills,u.experience,u.portfolio FROM applications a JOIN users u ON u.id=a.freelancer_id WHERE a.job_id=$1 ORDER BY a.created_at LIMIT 100`,
        [j.id],
      )
    ).rows;
    res.json(
      rows.map((a) => ({
        ...a,
        ...calculateMatchScore(j.required_skills, a.skills),
      })),
    );
  });
  app.post("/api/jobs/:id/hire", auth, async (req, res) => {
    const body = z.object({ applicationId: id }).strict().parse(req.body);
    const j = await job(req.params.id);
    if (j.client_id !== res.locals.user.id)
      throw new HttpError(403, "Only the owner can hire");
    await db.transaction(async (tx) => {
      const a = (
        await tx.query<{ freelancer_id: string }>(
          `SELECT freelancer_id FROM applications WHERE id=$1 AND job_id=$2 AND status='pending'`,
          [body.applicationId, j.id],
        )
      ).rows[0];
      if (!a) throw conflict("Application is unavailable");
      const changed = await tx.query(
        `UPDATE jobs SET freelancer_id=$1,status='in_progress' WHERE id=$2 AND status='open' AND freelancer_id IS NULL AND hidden=false RETURNING id`,
        [a.freelancer_id, j.id],
      );
      if (!changed.rows.length)
        throw conflict("This project is no longer available for hiring");
      await tx.query(
        `UPDATE applications SET status=CASE WHEN id=$1 THEN 'accepted' ELSE 'declined' END WHERE job_id=$2`,
        [body.applicationId, j.id],
      );
      await tx.query(
        `INSERT INTO conversations(id,job_id,client_id,freelancer_id) VALUES ($1,$2,$3,$4) ON CONFLICT(job_id,freelancer_id) DO NOTHING`,
        [randomUUID(), j.id, j.client_id, a.freelancer_id],
      );
    });
    res.json({ ok: true });
  });
  app.post("/api/jobs/:id/complete", auth, async (req, res) => {
    z.object({}).strict().parse(req.body);
    const j = await job(req.params.id);
    if (j.client_id !== res.locals.user.id)
      throw new HttpError(403, "Only the project owner can confirm completion");
    const result = await db.query(
      `UPDATE jobs SET status='closed',completed_at=now() WHERE id=$1 AND status='in_progress' AND freelancer_id IS NOT NULL AND completed_at IS NULL RETURNING id`,
      [j.id],
    );
    if (!result.rows.length)
      throw conflict("Only an assigned, in-progress project can be completed");
    res.json({ ok: true });
  });
  app.post("/api/conversations", auth, async (req, res) => {
    const b = z
      .object({ jobId: id, freelancerId: id.optional() })
      .strict()
      .parse(req.body);
    const j = await job(b.jobId),
      u = res.locals.user;
    const f = u.role === "freelancer" ? u.id : b.freelancerId;
    if (!f || (u.role === "client" && j.client_id !== u.id))
      throw new HttpError(403, "You cannot start this conversation");
    const applied = (
      await db.query(
        `SELECT id FROM applications WHERE job_id=$1 AND freelancer_id=$2`,
        [j.id, f],
      )
    ).rows.length;
    if (!applied)
      throw new HttpError(
        403,
        "An application is required before starting a conversation",
      );
    const result = await db.query(
      `INSERT INTO conversations(id,job_id,client_id,freelancer_id) VALUES ($1,$2,$3,$4) ON CONFLICT(job_id,freelancer_id) DO UPDATE SET job_id=excluded.job_id RETURNING id`,
      [randomUUID(), j.id, j.client_id, f],
    );
    res.status(201).json(result.rows[0]);
  });
  app.get("/api/conversations", auth, async (_req, res) => {
    res.json(
      (
        await db.query(
          `SELECT c.id,c.job_id AS "jobId",j.title,u.name AS "otherName" FROM conversations c JOIN jobs j ON j.id=c.job_id JOIN users u ON u.id=CASE WHEN c.client_id=$1 THEN c.freelancer_id ELSE c.client_id END WHERE c.client_id=$1 OR c.freelancer_id=$1 ORDER BY c.created_at DESC LIMIT 100`,
          [res.locals.user.id],
        )
      ).rows,
    );
  });
  async function conversation(conversationId: unknown, userId: string) {
    const result = await db.query(
      `SELECT id FROM conversations WHERE id=$1 AND (client_id=$2 OR freelancer_id=$2)`,
      [id.parse(conversationId), userId],
    );
    if (!result.rows.length) throw new HttpError(404, "Conversation not found");
  }
  app.get("/api/conversations/:id", auth, async (req, res) => {
    await conversation(req.params.id, res.locals.user.id);
    const q = z
      .object({ before: z.iso.datetime().optional() })
      .parse(req.query);
    res
      .set("Cache-Control", "no-store")
      .json(
        (
          await db.query(
            `SELECT m.id,m.sender_id AS "senderId",u.name AS "senderName",m.content,m.created_at AS "createdAt" FROM messages m JOIN users u ON u.id=m.sender_id WHERE m.conversation_id=$1 AND ($2::timestamptz IS NULL OR m.created_at<$2) ORDER BY m.created_at DESC,m.id DESC LIMIT 100`,
            [req.params.id, q.before || null],
          )
        ).rows.reverse(),
      );
  });
  app.post("/api/messages", auth, async (req, res) => {
    const b = z
      .object({
        conversationId: id,
        content: z.string().trim().min(1).max(4000),
      })
      .strict()
      .parse(req.body);
    await conversation(b.conversationId, res.locals.user.id);
    const messageId = randomUUID();
    await db.query(
      "INSERT INTO messages(id,conversation_id,sender_id,content) VALUES ($1,$2,$3,$4)",
      [messageId, b.conversationId, res.locals.user.id, b.content],
    );
    res.status(201).json({ id: messageId });
  });
  app.get("/api/users/:id/reviews", auth, async (req, res) => {
    const userId = id.parse(req.params.id);
    const summary = (
      await db.query<{ count: number; average: number }>(
        `SELECT count(*)::int AS count,coalesce(round(avg(rating),1),0)::float8 AS average FROM reviews WHERE reviewed_user_id=$1`,
        [userId],
      )
    ).rows[0];
    const reviews = (
      await db.query(
        `SELECT r.id,r.job_id AS "jobId",r.rating,r.comment,r.created_at AS "createdAt",u.name AS "reviewerName",j.title FROM reviews r JOIN users u ON u.id=r.reviewer_id JOIN jobs j ON j.id=r.job_id WHERE reviewed_user_id=$1 ORDER BY r.created_at DESC LIMIT 100`,
        [userId],
      )
    ).rows;
    res.json({ ...summary, reviews });
  });
  app.post("/api/reviews", auth, async (req, res) => {
    const b = z
      .object({
        jobId: id,
        rating: z.number().int().min(1).max(5),
        comment: z.string().trim().min(5).max(2000),
      })
      .strict()
      .parse(req.body);
    const j = await job(b.jobId),
      u = res.locals.user;
    if (
      !j.freelancer_id ||
      j.status !== "closed" ||
      !("completed_at" in j) ||
      !j.completed_at
    )
      throw conflict("Reviews require a completed assignment");
    if (![j.client_id, j.freelancer_id].includes(u.id))
      throw new HttpError(403, "Only project participants may review");
    try {
      const reviewId = randomUUID();
      await db.query(
        `INSERT INTO reviews(id,job_id,reviewer_id,reviewed_user_id,rating,comment) VALUES ($1,$2,$3,$4,$5,$6)`,
        [
          reviewId,
          j.id,
          u.id,
          u.id === j.client_id ? j.freelancer_id : j.client_id,
          b.rating,
          b.comment,
        ],
      );
      res.status(201).json({ id: reviewId });
    } catch (e) {
      if ((e as { code: string }).code === "23505")
        throw conflict("You have already reviewed this project");
      throw e;
    }
  });
  app.post("/api/connect/onboard", auth, freelancer, async (req, res) => {
    z.object({}).strict().parse(req.body);
    const provider = requireStripe(),
      u = res.locals.user;
    let account = (
      await db.query<{ stripe_account_id: string }>(
        "SELECT stripe_account_id FROM connected_accounts WHERE user_id=$1",
        [u.id],
      )
    ).rows[0]?.stripe_account_id;
    if (!account) {
      const created = await provider.accounts.create(
        { type: "express", metadata: { userId: u.id } },
        { idempotencyKey: `connect-${u.id}` },
      );
      account = created.id;
      await db.query(
        "INSERT INTO connected_accounts(user_id,stripe_account_id) VALUES ($1,$2) ON CONFLICT(user_id) DO NOTHING",
        [u.id, account],
      );
    }
    const link = await provider.accountLinks.create({
      account,
      refresh_url: origin + "/?connect=refresh",
      return_url: origin + "/?connect=returned",
      type: "account_onboarding",
    });
    res.json({ url: link.url });
  });
  app.get("/api/connect/status", auth, freelancer, async (_req, res) => {
    const row = (
      await db.query<{ stripe_account_id: string }>(
        "SELECT stripe_account_id FROM connected_accounts WHERE user_id=$1",
        [res.locals.user.id],
      )
    ).rows[0];
    if (!stripe || !row)
      return res.json({ configured: !!stripe, ready: false });
    const account = await stripe.accounts.retrieve(row.stripe_account_id);
    res.json({
      configured: true,
      ready: account.charges_enabled && account.payouts_enabled,
    });
  });
  app.post("/api/payments", auth, async (req, res) => {
    const b = z.object({ jobId: id }).strict().parse(req.body);
    const j = await job(b.jobId),
      u = res.locals.user;
    if (j.client_id !== u.id)
      throw new HttpError(403, "Only the project owner may pay");
    if (!j.freelancer_id || !["in_progress", "closed"].includes(j.status))
      throw conflict("Hire a freelancer before paying");
    const provider = requireStripe();
    const account = (
      await db.query<{ stripe_account_id: string }>(
        "SELECT stripe_account_id FROM connected_accounts WHERE user_id=$1",
        [j.freelancer_id],
      )
    ).rows[0];
    if (!account)
      throw conflict(
        "The freelancer must complete Stripe test onboarding first",
      );
    const details = await provider.accounts.retrieve(account.stripe_account_id);
    if (!details.charges_enabled || !details.payouts_enabled)
      throw conflict("The freelancer’s Stripe account is not ready");
    // A unique payment per job plus Stripe idempotency prevents concurrent duplicate charges.
    await db.query(
      `INSERT INTO payments(id,job_id,client_id,freelancer_id,amount_cents) VALUES ($1,$2,$3,$4,$5) ON CONFLICT(job_id) DO NOTHING`,
      [
        randomUUID(),
        j.id,
        j.client_id,
        j.freelancer_id,
        Math.round(Number(j.budget) * 100),
      ],
    );
    const p = (
      await db.query<{
        id: string;
        status: string;
        amount_cents: number;
        stripe_session_id: string | null;
        checkout_url: string | null;
        created_at: string;
      }>("SELECT * FROM payments WHERE job_id=$1", [j.id])
    ).rows[0];
    if (p.status === "paid")
      throw conflict("This project has already been paid");
    if (p.status === "expired")
      throw conflict(
        "Checkout expired. Contact the project administrator before creating another payment.",
      );
    if (p.stripe_session_id) {
      const existing = await provider.checkout.sessions.retrieve(
        p.stripe_session_id,
      );
      if (existing.livemode)
        throw new HttpError(502, "Live payments are disabled");
      if (
        existing.payment_status === "paid" &&
        existing.amount_total === p.amount_cents &&
        existing.currency === "usd"
      ) {
        await db.query("UPDATE payments SET status='paid' WHERE id=$1", [p.id]);
        throw conflict("Payment confirmed. Refresh the workspace.");
      }
      if (existing.status === "expired") {
        await db.query(
          "UPDATE payments SET status='expired' WHERE id=$1 AND status='pending'",
          [p.id],
        );
        throw conflict("Checkout expired. Contact the administrator.");
      }
      if (!existing.url || existing.status !== "open")
        throw conflict(
          "Checkout is being processed. Refresh after confirmation.",
        );
      return res.status(200).json({ id: p.id, url: existing.url });
    }
    if (Date.now() - new Date(p.created_at).getTime() > 23 * 3600 * 1000)
      throw conflict(
        "Payment setup needs administrator reconciliation before retrying",
      );
    const checkout = await provider.checkout.sessions.create(
      {
        mode: "payment",
        allowed_payment_method_types: ["card"],
        client_reference_id: p.id,
        metadata: { paymentId: p.id },
        line_items: [
          {
            price_data: {
              currency: "usd",
              unit_amount: p.amount_cents,
              product_data: { name: j.title },
            },
            quantity: 1,
          },
        ],
        payment_intent_data: {
          transfer_data: { destination: account.stripe_account_id },
          metadata: { paymentId: p.id },
        },
        success_url: origin + "/?payment=returned",
        cancel_url: origin + "/?payment=cancelled",
      },
      { idempotencyKey: `checkout-${p.id}` },
    );
    if (checkout.livemode)
      throw new HttpError(502, "Live payments are disabled");
    await db.query(
      "UPDATE payments SET stripe_session_id=$1,checkout_url=$2 WHERE id=$3",
      [checkout.id, checkout.url, p.id],
    );
    res.status(201).json({ id: p.id, url: checkout.url });
  });
  app.get("/api/payments/:id", auth, async (req, res) => {
    const result = await db.query<{
      id: string;
      clientId: string;
      freelancerId: string;
    }>(
      `SELECT id,job_id AS "jobId",client_id AS "clientId",freelancer_id AS "freelancerId",amount_cents AS "amountCents",status FROM payments WHERE id=$1 AND (client_id=$2 OR freelancer_id=$2)`,
      [id.parse(req.params.id), res.locals.user.id],
    );
    if (!result.rows.length) throw new HttpError(404, "Payment not found");
    res.json(result.rows[0]);
  });
  app.post("/api/reports", auth, async (req, res) => {
    const b = z
      .object({ jobId: id, reason: z.string().trim().min(10).max(2000) })
      .strict()
      .parse(req.body);
    await job(b.jobId);
    const reportId = randomUUID();
    await db.query(
      "INSERT INTO reports(id,reporter_id,job_id,reason) VALUES ($1,$2,$3,$4)",
      [reportId, res.locals.user.id, b.jobId, b.reason],
    );
    res.status(201).json({ id: reportId });
  });
  app.get("/api/admin/reports", auth, administrator, async (_req, res) => {
    res.json(
      (
        await db.query(
          `SELECT r.id,r.job_id AS "jobId",r.reason,r.resolved,r.created_at AS "createdAt",j.title,j.hidden FROM reports r JOIN jobs j ON j.id=r.job_id ORDER BY r.created_at DESC LIMIT 100`,
        )
      ).rows,
    );
  });
  app.post(
    "/api/admin/jobs/:id/moderate",
    auth,
    administrator,
    async (req, res) => {
      const b = z.object({ hidden: z.boolean() }).strict().parse(req.body),
        j = await job(req.params.id);
      await db.transaction(async (tx) => {
        await tx.query("UPDATE jobs SET hidden=$1 WHERE id=$2", [
          b.hidden,
          j.id,
        ]);
        await tx.query("UPDATE reports SET resolved=true WHERE job_id=$1", [
          j.id,
        ]);
        await tx.query(
          "INSERT INTO moderation_log(id,admin_id,job_id,action) VALUES ($1,$2,$3,$4)",
          [
            randomUUID(),
            res.locals.user.id,
            j.id,
            b.hidden ? "hide" : "restore",
          ],
        );
      });
      res.json({ ok: true });
    },
  );
}
