/**
 * @file The only place that talks to the server. Keeps the operator token and
 * sends the user back to the login page when it expires.
 *
 * Connected to: used by every page.
 */
const TOKEN_KEY = "ndr-pilot-token";

export const token = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (value: string) => sessionStorage.setItem(TOKEN_KEY, value),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

/** Calls `/api/ops{path}`; a `body` makes it a POST. Throws with the server's message. */
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/ops${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token.get() ?? ""}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401 && path !== "/login") {
    token.clear();
    window.location.assign("/login");
  }
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data as T;
}
