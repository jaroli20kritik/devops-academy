import { useAuth, authApi, fromServerList, progressApi, refreshSession, toServerList, type AuthResponse } from "./api";
import { useProgress } from "./progress";

/**
 * Login / register ke baad: browser ki guest progress server pe bhejo, server merge karke
 * poori list wapas deta hai, wahi local store mein rakho.
 */
export async function startSession(session: AuthResponse) {
  useAuth.getState().setSession(session);
  const local = toServerList(useProgress.getState().lessons);
  const merged = await progressApi.importGuest(local);
  useProgress.getState().replaceAll(fromServerList(merged.lessons));
}

/** App start: refresh cookie valid hai to user ko silently login rakho. */
export async function restoreSession() {
  try {
    if (await refreshSession()) {
      const server = await progressApi.list();
      const local = useProgress.getState().lessons;
      // Local mein kuch aisa ho jo server pe nahi (offline kaam), to merge karwa lo.
      const merged = Object.keys(local).length ? await progressApi.importGuest(toServerList(local)) : server;
      useProgress.getState().replaceAll(fromServerList(merged.lessons));
    }
  } catch {
    // API band hai ya network nahi — guest mode chalta rahega.
  } finally {
    useAuth.getState().setReady();
  }
}

export async function endSession() {
  try {
    await authApi.logout();
  } finally {
    useAuth.getState().setSession(null);
    // Logout ke baad doosra user isi browser pe purani progress na dekhe.
    useProgress.getState().reset();
  }
}

/** Progress update: local turant, server pe background mein (logged in ho to). */
export function recordViewed(key: string) {
  useProgress.getState().markViewed(key);
  if (useAuth.getState().accessToken) {
    const status = useProgress.getState().lessons[key]?.status ?? "InProgress";
    void progressApi.update(key, status).catch(() => undefined);
  }
}

export function recordCompleted(key: string, completed: boolean) {
  useProgress.getState().setCompleted(key, completed);
  if (useAuth.getState().accessToken) {
    void progressApi.update(key, completed ? "Completed" : "InProgress").catch(() => undefined);
  }
}
