const UNREACHABLE = "Could not connect. Check that the server is running.";

// Reserves a seat: a new room without a code, an existing room with one.
// Returns { ok: true, token } or { ok: false, status, error }. Status 0 means no usable answer.
export async function reserveSeat(request, { name, code }) {
  const path = code ? `/rooms/${encodeURIComponent(code)}/join` : "/rooms";
  try {
    const response = await request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = await response.json();
    if (response.ok && data.token) return { ok: true, token: data.token };
    if (!response.ok && data.error) return { ok: false, status: response.status, error: data.error };
  } catch {
    // Offline, timed out, or the dev proxy answered with something other than JSON.
  }
  return { ok: false, status: 0, error: UNREACHABLE };
}

export async function isServerOnline(request) {
  try {
    return (await request("/health", { signal: AbortSignal.timeout(5_000) })).ok;
  } catch {
    return false;
  }
}
