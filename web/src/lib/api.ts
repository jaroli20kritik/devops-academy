import { create } from "zustand";
import type { LessonProgress, LessonStatus } from "./progress";

export type User = {
  id: string;
  email: string;
  displayName: string;
  theme: "dark" | "light";
  currentLevel: number;
};

export type AuthResponse = { accessToken: string; expiresAt: string; user: User };

type AuthState = {
  accessToken: string | null;
  user: User | null;
  /** true jab startup pe refresh-cookie check ho chuka ho. */
  ready: boolean;
  setSession: (r: AuthResponse | null) => void;
  setReady: () => void;
};

/** Access token sirf memory mein — localStorage mein kabhi nahi (XSS se bachne ke liye). */
export const useAuth = create<AuthState>()((set) => ({
  accessToken: null,
  user: null,
  ready: false,
  setSession: (r) => set({ accessToken: r?.accessToken ?? null, user: r?.user ?? null }),
  setReady: () => set({ ready: true }),
}));

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const BASE = "/api/v1";

async function raw(path: string, init: RequestInit = {}): Promise<Response> {
  const token = useAuth.getState().accessToken;
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(BASE + path, { ...init, headers, credentials: "include" });
}

async function readError(res: Response): Promise<ApiError> {
  let message = `Request fail hui (HTTP ${res.status})`;
  try {
    const body = await res.json();
    message = body.detail ?? body.title ?? message;
  } catch {
    /* body JSON nahi tha */
  }
  return new ApiError(res.status, message);
}

let refreshing: Promise<boolean> | null = null;

/** HttpOnly refresh cookie se naya access token. Ek time pe ek hi refresh call. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${BASE}/auth/refresh`, { method: "POST", credentials: "include" });
      if (!res.ok) {
        useAuth.getState().setSession(null);
        return false;
      }
      useAuth.getState().setSession((await res.json()) as AuthResponse);
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** JSON API call; 401 aane par ek baar token refresh karke retry. */
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res = await raw(path, init);
  if (res.status === 401 && useAuth.getState().accessToken && (await refreshSession())) {
    res = await raw(path, init);
  }
  if (!res.ok) throw await readError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export type ServerLessonProgress = {
  lessonKey: string;
  status: LessonStatus;
  lastViewedAt: string;
  completedAt: string | null;
};

export const toServerList = (lessons: Record<string, LessonProgress>): ServerLessonProgress[] =>
  Object.entries(lessons).map(([lessonKey, p]) => ({ lessonKey, ...p }));

export const fromServerList = (list: ServerLessonProgress[]): Record<string, LessonProgress> =>
  Object.fromEntries(list.map(({ lessonKey, ...p }) => [lessonKey, p]));

export const authApi = {
  login: (email: string, password: string) =>
    api<AuthResponse>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (email: string, displayName: string, password: string) =>
    api<AuthResponse>("/auth/register", { method: "POST", body: JSON.stringify({ email, displayName, password }) }),
  logout: () => api<void>("/auth/logout", { method: "POST" }),
};

export const progressApi = {
  list: () => api<{ lessons: ServerLessonProgress[] }>("/progress"),
  update: (lessonKey: string, status: LessonStatus) =>
    api<void>(`/progress/lessons/${lessonKey}`, { method: "PUT", body: JSON.stringify({ status }) }),
  importGuest: (lessons: ServerLessonProgress[]) =>
    api<{ lessons: ServerLessonProgress[] }>("/progress/import-guest", {
      method: "POST",
      body: JSON.stringify({ lessons }),
    }),
};
