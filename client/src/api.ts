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

async function request(url: string, body?: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { response, data: await response.json().catch(() => ({})) };
}

/** Calls `/api{path}` without a login, for the landing page and customer chat. */
export async function publicApi<T>(path: string, body?: unknown): Promise<T> {
  const { response, data } = await request(`/api${path}`, body);
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data as T;
}

/** Calls `/api/ops{path}`; a `body` makes it a POST. Throws with the server's message. */
export async function api<T>(path: string, body?: unknown): Promise<T> {
  const { response, data } = await request(`/api/ops${path}`, body, { authorization: `Bearer ${token.get() ?? ""}` });
  if (response.status === 401 && path !== "/login") {
    token.clear();
    window.location.assign("/login");
  }
  if (!response.ok) throw new Error(data.error ?? `Request failed (${response.status})`);
  return data as T;
}
