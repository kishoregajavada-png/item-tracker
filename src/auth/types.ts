export interface StoredUser {
  id: string;
  name: string;
  email: string;
  salt: string;
  hash: string;
  iterations: number;
  createdAt: string;
}

export interface AuthSession {
  userId: string;
  name: string;
  email: string;
  startedAt: string;
}

export type PasswordStrengthLabel = "Weak" | "Fair" | "Strong";

export interface PasswordStrengthInfo {
  label: PasswordStrengthLabel;
  score: 1 | 2 | 3;
}

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  guidelinesAccepted: boolean;
}

export interface LogInInput {
  email: string;
  password: string;
}

export type AuthActionResult =
  | { ok: true; session: AuthSession }
  | {
      ok: false;
      error: string;
      lockedUntilMs?: number;
      fieldErrors?: Record<string, string>;
    };
