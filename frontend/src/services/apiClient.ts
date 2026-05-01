const raw = import.meta.env.VITE_API_URL;
/** Use same-origin /api in dev (Vite proxy) unless overridden */
export const API_BASE = (raw ?? "/api").replace(/\/$/, "");

let csrf: string | null = null;

async function ensureCsrf(): Promise<string | null> {
  if (csrf) return csrf;
  const r = await fetch(`${API_BASE}/auth/csrf/`, {
    credentials: "include",
  });
  if (!r.ok) return null;
  const j = (await r.json()) as { csrfToken?: string };
  csrf = j.csrfToken ?? null;
  return csrf;
}

export function resetCsrf() {
  csrf = null;
}

/** Path after API mount (e.g. /auth/me/) for refresh skip rules. */
function authRelativePath(apiPath: string): string {
  let pathname = apiPath.startsWith("http") ? new URL(apiPath).pathname : apiPath;
  const base = API_BASE.replace(/\/$/, "");
  let mount = base;
  if (base.startsWith("http")) {
    try {
      mount = new URL(base.endsWith("/") ? base : `${base}/`).pathname.replace(/\/$/, "") || "/";
    } catch {
      mount = "/api";
    }
  }
  const rel = pathname.startsWith(mount) ? pathname.slice(mount.length) || "/" : pathname;
  return rel.startsWith("/") ? rel : `/${rel}`;
}

/** Avoid refresh loop on auth endpoints that return 401 for wrong credentials / missing refresh. */
function shouldTryRefreshToken(apiPath: string): boolean {
  const rel = authRelativePath(apiPath);
  if (rel.startsWith("/auth/login") || rel.startsWith("/auth/signup")) return false;
  if (rel.startsWith("/auth/refresh")) return false;
  if (rel.startsWith("/auth/csrf")) return false;
  return true;
}

let refreshInFlight: Promise<boolean> | null = null;

/**
 * POST /auth/refresh/ using httpOnly refresh cookie; sets new access (and rotated refresh) cookies.
 */
async function tryRefreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const t = await ensureCsrf();
        const headers = new Headers({ "Content-Type": "application/json" });
        if (t) headers.set("X-CSRFToken", t);
        const res = await fetch(`${API_BASE}/auth/refresh/`, {
          method: "POST",
          headers,
          credentials: "include",
          body: "{}",
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

async function buildHeaders(init: RequestInit, method: string): Promise<Headers> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const t = await ensureCsrf();
    if (t) headers.set("X-CSRFToken", t);
  }
  return headers;
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T | null> {
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const method = (init.method ?? "GET").toUpperCase();
  let headers = await buildHeaders(init, method);

  let res = await fetch(url, {
    ...init,
    headers,
    credentials: "include",
  });

  if (res.status === 401 && shouldTryRefreshToken(url)) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      headers = await buildHeaders(init, method);
      res = await fetch(url, {
        ...init,
        headers,
        credentials: "include",
      });
    }
  }

  if (!res.ok) {
    const msg = await res.text();
    throw new Error(msg || res.statusText);
  }
  if (res.status === 204) return null;
  return (await res.json()) as T;
}
