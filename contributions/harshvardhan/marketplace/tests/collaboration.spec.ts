import { test, expect } from "@playwright/test";
test("apply, match, hire, private chat, complete and exchange reviews", async ({
  page,
  browser,
}) => {
  test.setTimeout(90000);
  const suffix = Date.now(),
    title = "Secure collaboration " + suffix,
    password = "secure-password-123";
  async function register(
    p: typeof page,
    name: string,
    role: string,
    email: string,
  ) {
    await p.goto("/");
    await p
      .getByRole("button", { name: "Join the network", exact: true })
      .click();
    await p.getByLabel("Full name", { exact: true }).fill(name);
    await p.getByLabel("I’m joining as a").selectOption(role);
    await p.getByLabel("Email address").fill(email);
    await p.getByLabel(/^Password/).fill(password);
    await p
      .getByRole("button", { name: "Create account", exact: true })
      .click();
    await expect(
      p.getByRole("button", { name: "My profile", exact: true }),
    ).toBeVisible();
  }
  await register(
    page,
    "Collaboration Client",
    "client",
    `collab-client-${suffix}@example.com`,
  );
  await page.getByRole("button", { name: "Post a job", exact: true }).click();
  await page.getByLabel("Project title").fill(title);
  await page
    .getByLabel("Description", { exact: true })
    .fill(
      "Build a secure and accessible marketplace with React and TypeScript.",
    );
  await page.getByLabel("Required skills").fill("React, TypeScript");
  await page.getByLabel("Budget (USD)", { exact: true }).fill("500");
  await page.getByRole("button", { name: "Publish project" }).click();
  await expect(
    page.getByRole("button", { name: title, exact: true }),
  ).toBeVisible();
  const workerContext = await browser.newContext(),
    worker = await workerContext.newPage();
  await register(
    worker,
    "Collaboration Worker",
    "freelancer",
    `collab-worker-${suffix}@example.com`,
  );
  await worker.getByRole("button", { name: "My profile", exact: true }).click();
  await worker.getByLabel("Skills").fill("React, TypeScript");
  await worker.getByRole("button", { name: "Save profile" }).click();
  await expect(worker.getByRole("status")).toContainText("Profile saved");
  await worker
    .getByRole("button", { name: "Discover jobs", exact: true })
    .click();
  await worker.getByLabel("Search jobs").fill(title);
  await worker.getByRole("button", { name: title, exact: true }).click();
  await expect(worker.getByText("100% skill match")).toBeVisible();
  await worker
    .getByLabel("Application cover letter")
    .fill("I can build this secure React and TypeScript marketplace.");
  await worker
    .getByRole("button", { name: "Apply to project", exact: true })
    .click();
  await expect(worker.getByText(/Application submitted/)).toBeVisible();
  await worker
    .getByRole("button", { name: "Message client", exact: true })
    .click();
  await worker.getByRole("tab", { name: "Private messages" }).click();
  await worker
    .getByRole("button", { name: new RegExp("Collaboration Client.*" + title) })
    .click();
  await worker
    .getByLabel("Message", { exact: true })
    .fill("Hello! Ready to discuss the deliverables.");
  await worker
    .getByRole("button", { name: "Send message", exact: true })
    .click();
  await expect(
    worker.getByText("Hello! Ready to discuss the deliverables.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: title, exact: true }).click();
  await page
    .getByRole("button", { name: "Applicants (1)", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: /Collaboration Worker · 100% match/ }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Hire Collaboration Worker", exact: true })
    .click();
  await expect(page.getByText(/Freelancer hired/)).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page
    .getByRole("button", { name: "Projects & messages", exact: true })
    .click();
  await expect(
    page.getByText("Payments are unavailable until Stripe test credentials", {
      exact: false,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open project messages", exact: true })
    .click();
  await expect(
    page.getByText("Hello! Ready to discuss the deliverables.", {
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByLabel("Message", { exact: true })
    .fill("Thanks, the work has been delivered and accepted.");
  await page.getByRole("button", { name: "Send message", exact: true }).click();
  await expect(
    page.getByText("Thanks, the work has been delivered and accepted.", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Projects & applications" }).click();
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Mark completed", exact: true })
    .click();
  await expect(
    page.getByText("Project completed. Both participants can now review."),
  ).toBeVisible();
  await page.getByText("Review your project partner", { exact: true }).click();
  await page
    .getByLabel("Review comment")
    .fill("Excellent and secure delivery!");
  await page
    .getByRole("button", { name: "Publish review", exact: true })
    .click();
  await expect(
    page.getByText("Review published.", { exact: true }),
  ).toBeVisible();
  await worker.getByRole("button", { name: "Refresh workspace" }).click();
  await worker.getByRole("tab", { name: "Projects & applications" }).click();
  await worker
    .getByText("Review your project partner", { exact: true })
    .click();
  await worker
    .getByLabel("Review comment")
    .fill("Great client and clear communication.");
  await worker
    .getByRole("button", { name: "Publish review", exact: true })
    .click();
  await expect(
    worker.getByText("Review published.", { exact: true }),
  ).toBeVisible();
  await worker.getByRole("tab", { name: "My reputation" }).click();
  await expect(
    worker.getByText("Excellent and secure delivery!", { exact: true }),
  ).toBeVisible();
  await worker.setViewportSize({ width: 390, height: 844 });
  expect(
    await worker.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await worker.screenshot({
    path: "test-results/collaboration-mobile.png",
    fullPage: true,
  });
  await page.screenshot({
    path: "test-results/collaboration-desktop.png",
    fullPage: true,
  });
  await workerContext.close();
});
