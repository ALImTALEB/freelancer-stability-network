export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const r = await fetch("/api" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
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
