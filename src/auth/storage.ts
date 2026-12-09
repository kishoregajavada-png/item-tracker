import type { AuthSession, StoredUser } from "./types";

const USERS_STORAGE_KEY = "lost_found_auth_users_v1";
const SESSION_STORAGE_KEY = "lost_found_auth_session_v1";

export function readStoredUsers(): StoredUser[] {
  try {
    const raw = globalThis.localStorage?.getItem(USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredUser =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as StoredUser).id === "string" &&
        typeof (item as StoredUser).email === "string" &&
        typeof (item as StoredUser).salt === "string" &&
        typeof (item as StoredUser).hash === "string",
    );
  } catch {
    return [];
  }
}

export function writeStoredUsers(users: readonly StoredUser[]): void {
  try {
    globalThis.localStorage?.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function readStoredSession(): AuthSession | null {
  try {
    const raw = globalThis.localStorage?.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (
      typeof parsed.userId === "string" &&
      typeof parsed.name === "string" &&
      typeof parsed.email === "string" &&
      typeof parsed.startedAt === "string"
    ) {
      return {
        userId: parsed.userId,
        name: parsed.name,
        email: parsed.email,
        startedAt: parsed.startedAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeStoredSession(session: AuthSession | null): void {
  try {
    if (!session) {
      globalThis.localStorage?.removeItem(SESSION_STORAGE_KEY);
    } else {
      globalThis.localStorage?.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify(session),
      );
    }
  } catch {
    // Ignore storage quota or private mode failures
  }
}
