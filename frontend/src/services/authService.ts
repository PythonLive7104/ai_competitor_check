import { apiFetch, resetCsrf } from "./apiClient";

export type User = {
  id: number;
  email: string;
  display_name: string;
  company_website_url?: string;
};

export async function login(email: string, password: string): Promise<User> {
  resetCsrf();
  return apiFetch<User>("/auth/login/", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  }) as Promise<User>;
}

export async function signup(payload: {
  email: string;
  password: string;
  display_name?: string;
}): Promise<User> {
  resetCsrf();
  return apiFetch<User>("/auth/signup/", {
    method: "POST",
    body: JSON.stringify(payload),
  }) as Promise<User>;
}

export async function logout() {
  await apiFetch("/auth/logout/", { method: "POST", body: "{}" });
  resetCsrf();
}

export async function me(): Promise<User> {
  return apiFetch<User>("/auth/me/") as Promise<User>;
}

export function normalizeWebsiteUrl(raw: string | undefined): string {
  const v = (raw ?? "").trim();
  if (!v) return "";
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(v)) return `https://${v.replace(/^\/+/, "")}`;
  return v;
}

export async function patchMe(data: Partial<{ display_name: string; company_website_url: string }>) {
  const payload = { ...data };
  if (payload.company_website_url !== undefined) {
    payload.company_website_url = normalizeWebsiteUrl(payload.company_website_url);
  }
  return apiFetch<User>("/auth/me/", {
    method: "PATCH",
    body: JSON.stringify(payload),
  }) as Promise<User>;
}

export async function changePassword(payload: { old_password: string; new_password: string }) {
  await apiFetch("/auth/password/change/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
