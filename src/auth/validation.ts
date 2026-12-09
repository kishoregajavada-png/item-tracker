import { CAMPUS_EMAIL_DOMAIN } from "../domain/constants";
import type { PasswordStrengthInfo, SignUpInput } from "./types";

const NAME_PATTERN = /^[A-Za-z\s'-]+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateName(rawName: string): string | null {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return "Please enter your full name.";
  }
  if (trimmed.length < 2 || trimmed.length > 60) {
    return "Full name must be between 2 and 60 characters.";
  }
  if (!NAME_PATTERN.test(trimmed)) {
    return "Use only letters, spaces, apostrophes, and hyphens in your name.";
  }
  return null;
}

export function validateCampusEmail(rawEmail: string): string | null {
  const trimmed = rawEmail.trim().toLowerCase();
  if (!trimmed) {
    return "Please enter your campus email address.";
  }
  if (!EMAIL_PATTERN.test(trimmed)) {
    return "Enter a valid email address (for example, name@aurora.edu.in).";
  }
  if (!trimmed.endsWith(`@${CAMPUS_EMAIL_DOMAIN.toLowerCase()}`)) {
    return `Use your campus email ending in @${CAMPUS_EMAIL_DOMAIN}.`;
  }
  return null;
}

export function validateLogInEmail(rawEmail: string): string | null {
  const trimmed = rawEmail.trim();
  if (!trimmed) {
    return "Please enter your campus email address.";
  }
  if (!EMAIL_PATTERN.test(trimmed)) {
    return "Enter a valid email address.";
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) {
    return "Please enter a password.";
  }
  if (password.length < 8) {
    return "Password must be at least 8 characters long.";
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return "Password must include at least one letter and one number.";
  }
  return null;
}

export function validateLogInPassword(password: string): string | null {
  if (!password) {
    return "Please enter your password.";
  }
  return null;
}

export function validateConfirmPassword(
  password: string,
  confirmPassword: string,
): string | null {
  if (!confirmPassword) {
    return "Please confirm your password.";
  }
  if (password !== confirmPassword) {
    return "Passwords don't match.";
  }
  return null;
}

export function validateGuidelinesAccepted(accepted: boolean): string | null {
  if (!accepted) {
    return "Please agree to the campus lost-and-found guidelines to continue.";
  }
  return null;
}

export function getPasswordStrength(password: string): PasswordStrengthInfo {
  if (!password) {
    return { label: "Weak", score: 1 };
  }

  const hasLength8 = password.length >= 8;
  const hasLength12 = password.length >= 12;
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  if (!hasLength8 || !(hasLower || hasUpper) || !hasDigit) {
    return { label: "Weak", score: 1 };
  }

  if (
    (hasLength12 && hasLower && hasUpper && hasDigit) ||
    (hasLength8 && hasLower && hasUpper && hasDigit && hasSymbol)
  ) {
    return { label: "Strong", score: 3 };
  }

  return { label: "Fair", score: 2 };
}

export function validateSignUpForm(
  input: SignUpInput,
): Record<string, string> {
  const errors: Record<string, string> = {};

  const nameError = validateName(input.name);
  if (nameError) errors.name = nameError;

  const emailError = validateCampusEmail(input.email);
  if (emailError) errors.email = emailError;

  const passwordError = validatePassword(input.password);
  if (passwordError) errors.password = passwordError;

  const confirmError = validateConfirmPassword(
    input.password,
    input.confirmPassword,
  );
  if (confirmError) errors.confirmPassword = confirmError;

  const guidelinesError = validateGuidelinesAccepted(input.guidelinesAccepted);
  if (guidelinesError) errors.guidelinesAccepted = guidelinesError;

  return errors;
}
