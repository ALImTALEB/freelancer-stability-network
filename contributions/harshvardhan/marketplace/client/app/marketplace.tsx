"use client";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "./api";
type Person = { id: string; role: "client" | "freelancer"; skills: string[] };
type Match = {
  score: number;
  matchedSkills: string[];
  missingSkills: string[];
};
type Applicant = {
  id: string;
  freelancerId: string;
  name: string;
  bio: string;
  skills: string[];
  coverLetter: string;
  status: string;
  score: number;
  experience: string;
  portfolio: string;
};
type ReviewSummary = {
  average: number;
  count: number;
  reviews: {
    id: string;
    reviewerName: string;
    rating: number;
    comment: string;
    title: string;
  }[];
};
export function Reputation({ userId }: { userId: string }) {
  const [data, setData] = useState<ReviewSummary | null>(null),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api<ReviewSummary>("/users/" + userId + "/reviews")
      .then((d) => {
        if (active) setData(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [userId]);
  return (
    <section className="reputation">
      <h3>Reputation</h3>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <p>
            {data.count
              ? `${data.average} / 5 · ${data.count} review${data.count === 1 ? "" : "s"}`
              : "No reviews yet. Reviews appear after completed work."}
          </p>
          {data.reviews.map((r) => (
            <article className="review" key={r.id}>
              <strong>
                {r.rating}/5 · {r.reviewerName}
              </strong>
              <small>{r.title}</small>
              <p>{r.comment}</p>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
export function ProjectActions({
  job,
  user,
  onUpdate,
  onMessages,
}: {
  job: { id: string; clientId: string; status: string };
  user: Person | null;
  onUpdate: () => void;
  onMessages: () => void;
}) {
  const [match, setMatch] = useState<Match | null>(null),
    [applicants, setApplicants] = useState<Applicant[]>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0),
    [showApplicants, setShowApplicants] = useState(false);
  useEffect(() => {
    if (!user) return;
    let active = true;
    if (user.role === "freelancer")
      api<Match>("/jobs/" + job.id + "/matches")
        .then((d) => {
          if (active) setMatch(d);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    if (user.id === job.clientId)
      api<Applicant[]>("/jobs/" + job.id + "/applications")
        .then((d) => {
          if (active) setApplicants(d);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [job.id, job.clientId, user, revision]);
  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await action(async () => {
      await api("/jobs/" + job.id + "/applications", "POST", {
        coverLetter: f.get("coverLetter"),
      });
      setNotice("Application submitted. You can now message the client.");
      onUpdate();
    });
  }
  async function message(freelancerId?: string) {
    await action(async () => {
      await api("/conversations", "POST", {
        jobId: job.id,
        ...(freelancerId ? { freelancerId } : {}),
      });
      onMessages();
    });
  }
  return (
    <section className="project-actions">
      <h3>Connect and collaborate</h3>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {!user ? (
        <p>Sign in or join the network to apply and connect.</p>
      ) : (
        <>
          {match && (
            <div className="match-summary">
              <strong>{match.score}% skill match</strong>
              <p>Matched: {match.matchedSkills.join(", ") || "None yet"}</p>
              <p>
                To develop:{" "}
                {match.missingSkills.join(", ") || "All requirements covered"}
              </p>
            </div>
          )}
          {user.role === "freelancer" && job.status === "open" && (
            <form onSubmit={apply}>
              <label>
                Application cover letter
                <textarea
                  name="coverLetter"
                  required
                  minLength={20}
                  maxLength={3000}
                  rows={3}
                  placeholder="Explain how your experience fits this project."
                />
              </label>
              <button className="dark-button" disabled={busy}>
                Apply to project
              </button>
            </form>
          )}
          {user.role === "freelancer" && (
            <button
              className="outline-button"
              disabled={busy}
              onClick={() => message()}
            >
              Message client
            </button>
          )}
          {user.id === job.clientId && (
            <>
              <button
                className="outline-button"
                onClick={() => setShowApplicants((v) => !v)}
              >
                Applicants ({applicants.length})
              </button>
              {showApplicants && (
                <div>
                  {!applicants.length && <p>No applications yet.</p>}
                  {applicants.map((a) => (
                    <article className="applicant" key={a.id}>
                      <h4>
                        {a.name} · {a.score}% match
                      </h4>
                      <p>{a.bio}</p>
                      <p>{a.coverLetter}</p>
                      <p>{a.skills.join(", ")}</p>
                      <p>{a.experience}</p>
                      {/^https?:\/\//i.test(a.portfolio) && (
                        <a
                          href={a.portfolio}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          View portfolio
                        </a>
                      )}
                      <p>Status: {a.status}</p>
                      <div className="action-row">
                        <button
                          className="outline-button"
                          disabled={busy}
                          onClick={() => message(a.freelancerId)}
                        >
                          Message {a.name}
                        </button>
                        {job.status === "open" && a.status === "pending" && (
                          <button
                            className="dark-button"
                            disabled={busy}
                            onClick={() =>
                              action(async () => {
                                await api("/jobs/" + job.id + "/hire", "POST", {
                                  applicationId: a.id,
                                });
                                setNotice(
                                  "Freelancer hired. Manage delivery from Projects & messages.",
                                );
                                setRevision((v) => v + 1);
                                onUpdate();
                              })
                            }
                          >
                            Hire {a.name}
                          </button>
                        )}
                      </div>
                      <Reputation userId={a.freelancerId} />
                    </article>
                  ))}
                </div>
              )}
            </>
          )}
          <details>
            <summary>Report this project</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void action(async () => {
                  await api("/reports", "POST", {
                    jobId: job.id,
                    reason: f.get("reason"),
                  });
                  setNotice("Report submitted for administrator review.");
                });
              }}
            >
              <label>
                Reason for report
                <textarea
                  name="reason"
                  required
                  minLength={10}
                  maxLength={2000}
                />
              </label>
              <button className="outline-button" disabled={busy}>
                Submit report
              </button>
            </form>
          </details>
          <Reputation userId={job.clientId} />
        </>
      )}
    </section>
  );
}
type Project = {
  id: string;
  title: string;
  status: string;
  clientId: string;
  freelancerId: string | null;
  clientName: string;
  freelancerName: string | null;
  budget: number;
  completedAt: string | null;
  paymentStatus: string | null;
};
type Application = {
  id: string;
  jobId: string;
  title: string;
  status: string;
  coverLetter: string;
};
type WorkspaceData = {
  jobs: Project[];
  applications: Application[];
  paymentsEnabled: boolean;
  isAdmin: boolean;
};
type Conversation = {
  id: string;
  jobId: string;
  title: string;
  otherName: string;
};
type Message = {
  id: string;
  senderId: string;
  senderName: string;
  content: string;
  createdAt: string;
};
type Recommendation = {
  id: string;
  title: string;
  budget: number;
  score: number;
  matchedSkills: string[];
};
type Report = {
  id: string;
  jobId: string;
  title: string;
  reason: string;
  hidden: boolean;
  resolved: boolean;
};
export function Workspace({ user }: { user: Person }) {
  const [data, setData] = useState<WorkspaceData | null>(null),
    [conversations, setConversations] = useState<Conversation[]>([]),
    [selected, setSelected] = useState(""),
    [messages, setMessages] = useState<Message[]>([]),
    [recommendations, setRecommendations] = useState<Recommendation[]>([]),
    [reports, setReports] = useState<Report[]>([]),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [revision, setRevision] = useState(0),
    [tab, setTab] = useState("projects"),
    [ready, setReady] = useState(false),
    [messageLoading, setMessageLoading] = useState(false),
    [connectReady, setConnectReady] = useState(false);
  useEffect(() => {
    let active = true;
    setError("");
    Promise.all([
      api<WorkspaceData>("/workspace"),
      api<Conversation[]>("/conversations"),
    ])
      .then(([d, c]) => {
        if (active) {
          setData(d);
          setConversations(c);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setReady(true);
      });
    if (user.role === "freelancer") {
      api<Recommendation[]>("/recommendations")
        .then((d) => {
          if (active) setRecommendations(d);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
      api<{ ready: boolean }>("/connect/status")
        .then((d) => {
          if (active) setConnectReady(d.ready);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    }
    return () => {
      active = false;
    };
  }, [user.id, user.role, revision]);
  useEffect(() => {
    if (!data?.isAdmin) return;
    let active = true;
    api<Report[]>("/admin/reports")
      .then((d) => {
        if (active) setReports(d);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [data?.isAdmin, revision]);
  useEffect(() => {
    if (!selected) return;
    let active = true;
    setMessageLoading(true);
    setMessages([]);
    const load = () =>
      api<Message[]>("/conversations/" + selected)
        .then((d) => {
          if (active) {
            setMessages(d);
            setMessageLoading(false);
          }
        })
        .catch((e) => {
          if (active) {
            setError(e.message);
            setMessageLoading(false);
          }
        });
    void load();
    const timer = setInterval(load, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selected, revision]);
  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      setRevision((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const redirect = (url: string) => {
    const parsed = new URL(url);
    if (
      parsed.protocol !== "https:" ||
      !(
        parsed.hostname === "checkout.stripe.com" ||
        parsed.hostname === "connect.stripe.com"
      )
    )
      throw new Error("Unexpected payment redirect");
    window.location.assign(url);
  };
  async function startChat(jobId: string) {
    await action(async () => {
      const c = await api<{ id: string }>("/conversations", "POST", { jobId });
      setSelected(c.id);
      setTab("messages");
    });
  }
  return (
    <section className="collaboration">
      <div className="section-heading">
        <div>
          <div className="eyebrow">FROM OPPORTUNITY TO DELIVERY</div>
          <h1>Your working network.</h1>
          <p>Manage applications, conversations, delivery, and reputation.</p>
        </div>
        <button
          className="outline-button"
          onClick={() => setRevision((v) => v + 1)}
        >
          Refresh workspace
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <div
        className="workspace-tabs"
        role="tablist"
        aria-label="Workspace sections"
      >
        {[
          "projects",
          "messages",
          ...(user.role === "freelancer" ? ["matches"] : []),
          "reputation",
          ...(data?.isAdmin ? ["moderation"] : []),
        ].map((t) => (
          <button
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? "active" : ""}
            key={t}
            onClick={() => setTab(t)}
          >
            {
              (
                {
                  projects: "Projects & applications",
                  messages: "Private messages",
                  matches: "Skill matches",
                  reputation: "My reputation",
                  moderation: "Moderation",
                } as Record<string, string>
              )[t]
            }
          </button>
        ))}
      </div>
      {!ready && <p role="status">Loading workspace…</p>}
      {tab === "projects" && data && (
        <>
          <div className="payment-banner">
            <strong>Stripe test payments</strong>
            <p>
              {data.paymentsEnabled
                ? "Test mode only. No real money is collected. Payment status updates after a signed Stripe webhook."
                : "Payments are unavailable until Stripe test credentials and a webhook are configured. All other marketplace features work without Stripe."}
            </p>
            {user.role === "freelancer" && (
              <>
                <p>
                  {connectReady
                    ? "Your test payout account is ready."
                    : "Complete test onboarding before a client can pay you."}
                </p>
                <button
                  className="outline-button"
                  disabled={busy || !data.paymentsEnabled}
                  onClick={() =>
                    action(async () => {
                      const link = await api<{ url: string }>(
                        "/connect/onboard",
                        "POST",
                        {},
                      );
                      redirect(link.url);
                    })
                  }
                >
                  Set up test payouts
                </button>
              </>
            )}
          </div>
          <h2>Active and completed projects</h2>
          {!data.jobs.length && (
            <p className="empty">
              Your hired projects will appear here. Clients can post jobs from
              My job postings.
            </p>
          )}
          <div className="project-list">
            {data.jobs.map((j) => (
              <article className="panel project-panel" key={j.id}>
                <div className="project-heading">
                  <h3>{j.title}</h3>
                  <span className="job-status">
                    {j.completedAt ? "completed" : j.status.replace("_", " ")}
                  </span>
                </div>
                <p>
                  Client: {j.clientName} · Freelancer:{" "}
                  {j.freelancerName || "Not yet hired"}
                </p>
                <p>
                  <strong>
                    {new Intl.NumberFormat("en-US", {
                      style: "currency",
                      currency: "USD",
                    }).format(j.budget)}
                  </strong>{" "}
                  · Payment: {j.paymentStatus || "Not started"}
                </p>
                <div className="action-row">
                  {j.freelancerId && (
                    <button
                      className="outline-button"
                      disabled={busy}
                      onClick={() => {
                        const c = conversations.find((c) => c.jobId === j.id);
                        if (c) {
                          setSelected(c.id);
                          setTab("messages");
                        } else
                          setError(
                            "Conversation not found. Refresh the workspace.",
                          );
                      }}
                    >
                      Open project messages
                    </button>
                  )}
                  {j.clientId === user.id &&
                    j.freelancerId &&
                    j.status === "in_progress" && (
                      <button
                        className="dark-button"
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Confirm that this project has been delivered? This enables both participants to review.",
                            )
                          )
                            void action(async () => {
                              await api(
                                "/jobs/" + j.id + "/complete",
                                "POST",
                                {},
                              );
                              setNotice(
                                "Project completed. Both participants can now review.",
                              );
                            });
                        }}
                      >
                        Mark completed
                      </button>
                    )}
                  {j.clientId === user.id &&
                    j.freelancerId &&
                    j.paymentStatus !== "paid" && (
                      <button
                        className="outline-button"
                        disabled={busy || !data.paymentsEnabled}
                        onClick={() =>
                          action(async () => {
                            const p = await api<{ url: string }>(
                              "/payments",
                              "POST",
                              { jobId: j.id },
                            );
                            redirect(p.url);
                          })
                        }
                      >
                        Pay in Stripe test mode
                      </button>
                    )}
                </div>
                {j.completedAt && (
                  <details>
                    <summary>Review your project partner</summary>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.currentTarget,
                          f = new FormData(form);
                        void action(async () => {
                          await api("/reviews", "POST", {
                            jobId: j.id,
                            rating: Number(f.get("rating")),
                            comment: f.get("comment"),
                          });
                          setNotice("Review published.");
                          form.reset();
                        });
                      }}
                    >
                      <label>
                        Rating
                        <select name="rating">
                          <option value="5">5 — Excellent</option>
                          <option value="4">4 — Good</option>
                          <option value="3">3 — Fair</option>
                          <option value="2">2 — Poor</option>
                          <option value="1">1 — Very poor</option>
                        </select>
                      </label>
                      <label>
                        Review comment
                        <textarea
                          name="comment"
                          required
                          minLength={5}
                          maxLength={2000}
                        />
                      </label>
                      <button className="dark-button" disabled={busy}>
                        Publish review
                      </button>
                    </form>
                  </details>
                )}
              </article>
            ))}
          </div>
          {user.role === "freelancer" && (
            <>
              <h2>Your applications</h2>
              {!data.applications.length && (
                <p>
                  No applications yet. Open a project in Discover jobs to apply.
                </p>
              )}
              {data.applications.map((a) => (
                <article className="panel application-panel" key={a.id}>
                  <h3>{a.title}</h3>
                  <p>Status: {a.status}</p>
                  <p>{a.coverLetter}</p>
                  <button
                    className="outline-button"
                    disabled={busy}
                    onClick={() => startChat(a.jobId)}
                  >
                    Message project client
                  </button>
                </article>
              ))}
            </>
          )}
        </>
      )}
      {tab === "messages" && (
        <div className="messaging">
          <aside className="conversation-list">
            <h2>Conversations</h2>
            {!conversations.length && (
              <p>
                Apply to a project or contact an applicant to start a private
                conversation.
              </p>
            )}
            {conversations.map((c) => (
              <button
                key={c.id}
                className={selected === c.id ? "active" : ""}
                onClick={() => setSelected(c.id)}
              >
                <strong>{c.otherName}</strong>
                <small>{c.title}</small>
              </button>
            ))}
          </aside>
          <section className="message-thread">
            <h2>
              {conversations.find((c) => c.id === selected)?.title ||
                "Select a conversation"}
            </h2>
            {selected && (
              <>
                <p className="muted">
                  Private to you and the other project participant. Latest 100
                  messages; refreshes every 10 seconds.
                </p>
                <div className="messages" aria-live="polite">
                  {messageLoading ? (
                    <p>Loading messages…</p>
                  ) : !messages.length ? (
                    <p>No messages yet. Say hello.</p>
                  ) : (
                    messages.map((m) => (
                      <article
                        className={
                          "message " + (m.senderId === user.id ? "own" : "")
                        }
                        key={m.id}
                      >
                        <strong>{m.senderName}</strong>
                        <p>{m.content}</p>
                        <small>{new Date(m.createdAt).toLocaleString()}</small>
                      </article>
                    ))
                  )}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget,
                      f = new FormData(form);
                    void action(async () => {
                      await api("/messages", "POST", {
                        conversationId: selected,
                        content: f.get("content"),
                      });
                      form.reset();
                    });
                  }}
                >
                  <label>
                    Message
                    <textarea
                      name="content"
                      required
                      maxLength={4000}
                      rows={3}
                    />
                  </label>
                  <button className="dark-button" disabled={busy}>
                    Send message
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}
      {tab === "matches" && (
        <>
          <h2>Recommended for your skills</h2>
          <p>
            Score = matching unique skills ÷ required unique skills. Add skills
            in My profile to improve recommendations. Recommendations consider
            the latest 200 open projects.
          </p>
          {!recommendations.length && <p>No open projects yet.</p>}
          <div className="job-grid">
            {recommendations.map((j) => (
              <article className="panel" key={j.id}>
                <h3>{j.title}</h3>
                <strong>{j.score}% match</strong>
                <p>{j.matchedSkills.join(", ") || "No matching skills yet"}</p>
                <p>Budget: ${j.budget.toFixed(2)}</p>
                <p>Find this project in Discover jobs to apply.</p>
              </article>
            ))}
          </div>
        </>
      )}
      {tab === "reputation" && (
        <div className="panel">
          <Reputation userId={user.id} />
        </div>
      )}
      {tab === "moderation" && data?.isAdmin && (
        <>
          <h2>Reported projects</h2>
          {!reports.length && <p>No reports.</p>}
          {reports.map((r) => (
            <article className="panel" key={r.id}>
              <h3>{r.title}</h3>
              <p>{r.reason}</p>
              <p>
                {r.resolved ? "Reviewed" : "Awaiting review"} ·{" "}
                {r.hidden ? "Hidden" : "Visible"}
              </p>
              <button
                className="outline-button"
                disabled={busy}
                onClick={() =>
                  action(async () => {
                    await api("/admin/jobs/" + r.jobId + "/moderate", "POST", {
                      hidden: !r.hidden,
                    });
                    setNotice("Moderation action recorded.");
                  })
                }
              >
                {r.hidden ? "Restore project" : "Hide project"}
              </button>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
