import { useState, type FormEvent } from "react";
import { CAMPUS_EMAIL_DOMAIN } from "../domain/constants";
import {
  DEMO_USER_ACCOUNT,
  logIn,
  logInDemo,
  signUp,
} from "../auth/authService";
import type { AuthSession } from "../auth/types";

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: "login" | "signup";
  onClose: () => void;
  onSuccess: (session: AuthSession) => void;
}

export function AuthModal({
  isOpen,
  initialMode = "login",
  onClose,
  onSuccess,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [guidelinesAccepted, setGuidelinesAccepted] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result =
        mode === "login"
          ? await logIn({ email, password })
          : await signUp({
              name,
              email,
              password,
              confirmPassword,
              guidelinesAccepted,
            });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSuccess(result.session);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const result = await logInDemo();
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onSuccess(result.session);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={mode === "login" ? "Log In" : "Sign Up"}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.65)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: "1rem",
      }}
    >
      <div
        className="modal-card"
        style={{
          background: "#ffffff",
          color: "#0f172a",
          borderRadius: "12px",
          padding: "1.5rem",
          width: "100%",
          maxWidth: "420px",
          boxShadow: "0 20px 40px rgba(0,0,0,0.25)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "1rem",
          }}
        >
          <h2 style={{ margin: 0, fontSize: "1.25rem" }}>
            {mode === "login" ? "Log In to Campus Account" : "Create Campus Account"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            style={{
              background: "transparent",
              border: "none",
              fontSize: "1.25rem",
              cursor: "pointer",
            }}
          >
            ×
          </button>
        </div>

        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
          <button
            type="button"
            className={`btn btn--sm ${mode === "login" ? "btn--accent" : "btn--ghost-light"}`}
            style={{
              color: mode === "login" ? undefined : "#0f172a",
              border: "1px solid #cbd5e1",
            }}
            onClick={() => {
              setMode("login");
              setError(null);
            }}
          >
            Log In
          </button>
          <button
            type="button"
            className={`btn btn--sm ${mode === "signup" ? "btn--accent" : "btn--ghost-light"}`}
            style={{
              color: mode === "signup" ? undefined : "#0f172a",
              border: "1px solid #cbd5e1",
            }}
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: "0.75rem" }}>
          {mode === "signup" && (
            <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.875rem" }}>
              <span>Full Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                required
                style={{ padding: "0.5rem", borderRadius: "6px", border: "1px solid #cbd5e1" }}
              />
            </label>
          )}

          <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.875rem" }}>
            <span>Campus Email (@{CAMPUS_EMAIL_DOMAIN})</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={`you@${CAMPUS_EMAIL_DOMAIN}`}
              required
              style={{ padding: "0.5rem", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            />
          </label>

          <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.875rem" }}>
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              required
              style={{ padding: "0.5rem", borderRadius: "6px", border: "1px solid #cbd5e1" }}
            />
          </label>

          {mode === "signup" && (
            <>
              <label style={{ display: "grid", gap: "0.25rem", fontSize: "0.875rem" }}>
                <span>Confirm Password</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  required
                  style={{ padding: "0.5rem", borderRadius: "6px", border: "1px solid #cbd5e1" }}
                />
              </label>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  fontSize: "0.8rem",
                }}
              >
                <input
                  type="checkbox"
                  checked={guidelinesAccepted}
                  onChange={(e) => setGuidelinesAccepted(e.target.checked)}
                />
                <span>I agree to campus lost-and-found privacy guidelines</span>
              </label>
            </>
          )}

          {error && (
            <div
              role="alert"
              style={{
                color: "#b91c1c",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                borderRadius: "6px",
                padding: "0.5rem 0.75rem",
                fontSize: "0.85rem",
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn btn--accent btn--sm"
            style={{ padding: "0.6rem 0.9rem", fontWeight: 600 }}
          >
            {submitting
              ? "Please wait..."
              : mode === "login"
                ? "Log In"
                : "Create Account"}
          </button>
        </form>

        <div
          style={{
            marginTop: "0.85rem",
            paddingTop: "0.85rem",
            borderTop: "1px solid #e2e8f0",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "0.5rem",
            fontSize: "0.8rem",
          }}
        >
          <span style={{ color: "#475569" }}>
            Demo: {DEMO_USER_ACCOUNT.email}
          </span>
          <button
            type="button"
            disabled={submitting}
            onClick={handleDemoLogin}
            className="btn btn--sm"
            style={{ border: "1px solid #cbd5e1", background: "#f8fafc", color: "#0f172a" }}
          >
            Quick Demo Login
          </button>
        </div>
      </div>
    </div>
  );
}
