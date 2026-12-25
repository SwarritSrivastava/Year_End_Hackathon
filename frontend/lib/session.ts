import type { AuthResponse } from "./api/types";

const KEY = "lb.session";

const DAY = 24 * 60 * 60 * 1000;

export function saveSession(session: AuthResponse, remember = false) {
  try {
    clearSession();
    localStorage.setItem(KEY, JSON.stringify({ ...session, expires_at: Date.now() + (remember ? 30 * DAY : DAY / 2) }));
  } catch {
  }
}

export function getSession(): AuthResponse | null {
  try {
    const raw = sessionStorage.getItem(KEY) ?? localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as AuthResponse & { expires_at?: number };
    if ((s.expires_at && s.expires_at < Date.now()) || tokenExpired(s)) {
      clearSession();
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

function tokenExpired(s: AuthResponse): boolean {
  const t = (s as { token?: string; access_token?: string }).token ?? (s as { access_token?: string }).access_token;
  const part = t?.split(".")[1];
  if (!part) return false;
  try {
    const exp = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/"))).exp;
    return typeof exp === "number" && exp * 1000 < Date.now();
  } catch {
    return false;
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
  } catch {}
}
