import { ApiError, type AuthApi } from "./types";

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "/api/app";

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      credentials: "same-origin",
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check that the backend is running.");
  }
  const body = await res.json().catch(() => undefined);
  if (!res.ok) {
    const b = body as { detail?: unknown; message?: unknown } | undefined;
    const text = typeof b?.message === "string" ? b.message : typeof b?.detail === "string" ? b.detail : null;
    throw new ApiError(res.status, text ?? `Request failed (${res.status}).`, body);
  }
  return body as T;
}

export const post = <T>(path: string, data?: unknown, method = "POST") =>
  request<T>(path, { method, body: data === undefined ? undefined : JSON.stringify(data) });

export const httpAuthApi: AuthApi = {
  login: (body) => post("/auth/login", body),
  signup: (body) => post("/auth/signup", body),
  getDemoPersonas: () => request("/auth/demo-personas"),
  demoLogin: (persona_id) => post("/auth/demo-login", { persona_id }),
};
