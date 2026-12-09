export const DEFAULT_PBKDF2_ITERATIONS = 100_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSaltBase64(byteLength = 16): string {
  const buffer = new ArrayBuffer(byteLength);
  const salt = new Uint8Array(buffer);
  globalThis.crypto.getRandomValues(salt);
  return bytesToBase64(salt);
}

export async function hashPassword(
  password: string,
  saltBase64: string,
  iterations = DEFAULT_PBKDF2_ITERATIONS,
): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Web Crypto API (crypto.subtle) is required for password hashing.");
  }

  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    "raw",
    encoder.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"],
  );

  const saltBytes = base64ToBytes(saltBase64);
  const derivedBits = await subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256,
  );

  return bytesToBase64(new Uint8Array(derivedBits));
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyPassword(
  password: string,
  saltBase64: string,
  expectedHashBase64: string,
  iterations = DEFAULT_PBKDF2_ITERATIONS,
): Promise<boolean> {
  if (!password || !saltBase64 || !expectedHashBase64) {
    return false;
  }
  const computedHash = await hashPassword(password, saltBase64, iterations);
  return constantTimeEqual(computedHash, expectedHashBase64);
}
