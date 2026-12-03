export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = body
    ? { "Content-Type": "application/json" }
    : {};
  if (!["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase())) {
    const tokenResponse = await fetch("/api/csrf", { cache: "no-store" });
    if (!tokenResponse.ok)
      throw new Error(
        "Unable to verify request. Please refresh and try again.",
      );
    const { csrfToken } = await tokenResponse.json();
    headers["X-CSRF-Token"] = csrfToken;
  }
  const r = await fetch("/api" + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) {
    const data = await r
      .json()
      .catch(() => ({ error: "Unable to connect. Please try again." }));
    throw new Error(data.error || "Request failed");
  }
  return r.status === 204 ? (undefined as T) : r.json();
}
