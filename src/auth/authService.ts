import { CAMPUS_EMAIL_DOMAIN } from "../domain/constants";
import {
  DEFAULT_PBKDF2_ITERATIONS,
  generateSaltBase64,
  hashPassword,
  verifyPassword,
} from "./passwordHash";
import {
  readStoredSession,
  readStoredUsers,
  writeStoredSession,
  writeStoredUsers,
} from "./storage";
import type {
  AuthActionResult,
  AuthSession,
  LogInInput,
  SignUpInput,
  StoredUser,
} from "./types";
import {
  validateLogInEmail,
  validateLogInPassword,
  validateSignUpForm,
} from "./validation";

export const DEMO_USER_ACCOUNT = {
  id: "user-demo-aurora",
  name: "Demo Student",
  email: `demo@${CAMPUS_EMAIL_DOMAIN}`,
  password: "Demo1234",
} as const;

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 30_000;
const DEFAULT_SIMULATED_DELAY_MS = 700;

interface AttemptRecord {
  count: number;
  lockedUntilMs: number | null;
}

const failedAttemptsByEmail = new Map<string, AttemptRecord>();

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createUserId(): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `user-${Date.now().toString(36)}-${randomPart}`;
}

export function resetAuthAttemptLimits(): void {
  failedAttemptsByEmail.clear();
}

export function getLoginLockoutRemainingMs(
  email: string,
  nowMs = Date.now(),
): number {
  const key = email.trim().toLowerCase();
  const record = failedAttemptsByEmail.get(key);
  if (!record?.lockedUntilMs) return 0;
  const remaining = record.lockedUntilMs - nowMs;
  if (remaining <= 0) {
    failedAttemptsByEmail.delete(key);
    return 0;
  }
  return remaining;
}

export async function ensureDemoUser(): Promise<StoredUser> {
  const users = readStoredUsers();
  const normalizedEmail = DEMO_USER_ACCOUNT.email.toLowerCase();
  const existing = users.find(
    (u) => u.email.toLowerCase() === normalizedEmail,
  );
  if (existing) {
    return existing;
  }

  const salt = generateSaltBase64();
  const hash = await hashPassword(
    DEMO_USER_ACCOUNT.password,
    salt,
    DEFAULT_PBKDF2_ITERATIONS,
  );

  const demoUser: StoredUser = {
    id: DEMO_USER_ACCOUNT.id,
    name: DEMO_USER_ACCOUNT.name,
    email: normalizedEmail,
    salt,
    hash,
    iterations: DEFAULT_PBKDF2_ITERATIONS,
    createdAt: new Date().toISOString(),
  };

  writeStoredUsers([...users, demoUser]);
  return demoUser;
}

export interface AuthCallOptions {
  delayMs?: number;
  nowMs?: number;
}

export async function signUp(
  input: SignUpInput,
  options: AuthCallOptions = {},
): Promise<AuthActionResult> {
  const delayMs = options.delayMs ?? DEFAULT_SIMULATED_DELAY_MS;
  const trimmedInput: SignUpInput = {
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    password: input.password,
    confirmPassword: input.confirmPassword,
    guidelinesAccepted: input.guidelinesAccepted,
  };

  const fieldErrors = validateSignUpForm(trimmedInput);
  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: "Please fix the highlighted fields to create your account.",
      fieldErrors,
    };
  }

  await sleep(delayMs);

  const existingUsers = readStoredUsers();
  const duplicate = existingUsers.some(
    (u) => u.email.toLowerCase() === trimmedInput.email,
  );
  if (duplicate) {
    return {
      ok: false,
      error: "An account with this campus email already exists. Try logging in.",
      fieldErrors: {
        email: "This campus email is already registered.",
      },
    };
  }

  const salt = generateSaltBase64();
  const hash = await hashPassword(
    trimmedInput.password,
    salt,
    DEFAULT_PBKDF2_ITERATIONS,
  );

  const nowIso = new Date().toISOString();
  const newUser: StoredUser = {
    id: createUserId(),
    name: trimmedInput.name,
    email: trimmedInput.email,
    salt,
    hash,
    iterations: DEFAULT_PBKDF2_ITERATIONS,
    createdAt: nowIso,
  };

  writeStoredUsers([...existingUsers, newUser]);

  const session: AuthSession = {
    userId: newUser.id,
    name: newUser.name,
    email: newUser.email,
    startedAt: nowIso,
  };
  writeStoredSession(session);

  return { ok: true, session };
}

export async function logIn(
  input: LogInInput,
  options: AuthCallOptions = {},
): Promise<AuthActionResult> {
  const delayMs = options.delayMs ?? DEFAULT_SIMULATED_DELAY_MS;
  const nowMs = options.nowMs ?? Date.now();
  const email = input.email.trim().toLowerCase();

  const fieldErrors: Record<string, string> = {};
  const emailErr = validateLogInEmail(email);
  if (emailErr) fieldErrors.email = emailErr;
  const passErr = validateLogInPassword(input.password);
  if (passErr) fieldErrors.password = passErr;

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: "Please enter both your email and password.",
      fieldErrors,
    };
  }

  const remainingLockMs = getLoginLockoutRemainingMs(email, nowMs);
  if (remainingLockMs > 0) {
    return {
      ok: false,
      error: "Too many attempts. Wait 30 seconds before trying again",
      lockedUntilMs: nowMs + remainingLockMs,
    };
  }

  await sleep(delayMs);

  const users = readStoredUsers();
  const user = users.find((u) => u.email.toLowerCase() === email);

  const passwordValid = user
    ? await verifyPassword(
        input.password,
        user.salt,
        user.hash,
        user.iterations,
      )
    : false;

  if (!user || !passwordValid) {
    const prev = failedAttemptsByEmail.get(email) ?? {
      count: 0,
      lockedUntilMs: null,
    };
    const nextCount = prev.count + 1;
    if (nextCount >= MAX_FAILED_LOGIN_ATTEMPTS) {
      const lockedUntilMs = nowMs + LOCKOUT_DURATION_MS;
      failedAttemptsByEmail.set(email, {
        count: nextCount,
        lockedUntilMs,
      });
      return {
        ok: false,
        error: "Too many attempts. Wait 30 seconds before trying again",
        lockedUntilMs,
      };
    }

    failedAttemptsByEmail.set(email, {
      count: nextCount,
      lockedUntilMs: null,
    });
    return {
      ok: false,
      error:
        "That email and password don't match. Try again or create an account.",
    };
  }

  failedAttemptsByEmail.delete(email);

  const session: AuthSession = {
    userId: user.id,
    name: user.name,
    email: user.email,
    startedAt: new Date().toISOString(),
  };
  writeStoredSession(session);

  return { ok: true, session };
}

export async function logInDemo(
  options: AuthCallOptions = {},
): Promise<AuthActionResult> {
  const delayMs = options.delayMs ?? DEFAULT_SIMULATED_DELAY_MS;
  await sleep(delayMs);
  const demoUser = await ensureDemoUser();
  const session: AuthSession = {
    userId: demoUser.id,
    name: demoUser.name,
    email: demoUser.email,
    startedAt: new Date().toISOString(),
  };
  writeStoredSession(session);
  return { ok: true, session };
}

export function signOut(): void {
  writeStoredSession(null);
}

export function getSession(): AuthSession | null {
  return readStoredSession();
}
