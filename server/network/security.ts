import {
  createHmac,
  createHash,
  randomInt,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
import { MAX_POST_IMAGE_BYTES } from "../../shared/media-limits";

function scrypt(
  password: string,
  salt: Buffer,
  keyLength: number,
  options: { N: number; r: number; p: number; maxmem: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, derived) => {
      if (error) reject(error);
      else resolve(derived as Buffer);
    });
  });
}
const PASSWORD_HASH_VERSION = "scrypt";
const SCRYPT_N = 32_768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const DUMMY_HASH = `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${Buffer.alloc(16).toString("base64url")}$${Buffer.alloc(SCRYPT_KEY_LENGTH).toString("base64url")}`;
export const DUMMY_PASSWORD_HASH = DUMMY_HASH;

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 256;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const EMAIL_VERIFY_TTL_MS = 10 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
export const INVITE_MAX_DAYS = 30;
export const MAX_MEDIA_INPUT_BYTES = MAX_POST_IMAGE_BYTES;
export const MAX_MEDIA_PIXELS = 25_000_000;

export const emailSchema = z.string().trim().email().max(320);
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH)
  .max(PASSWORD_MAX_LENGTH);
export const displayNameSchema = z.string().trim().min(1).max(120);
export const bioSchema = z.string().max(2_000);
export const idSchema = z.coerce.number().int().positive();

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function randomOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function randomEmailVerificationCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashEmailVerificationCode(
  accountId: number,
  code: string,
): string {
  const secret = process.env.NETWORK_EMAIL_CODE_SECRET;
  if (!secret || secret.length < 32)
    throw new Error("email_code_secret_not_configured");
  return createHmac("sha256", secret)
    .update(`${accountId}:${code}`, "utf8")
    .digest("hex");
}

export function hashOpaqueToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function constantTimeEqual(left: string, right: string): boolean {
  const leftBytes = Buffer.from(left, "utf8");
  const rightBytes = Buffer.from(right, "utf8");
  if (leftBytes.length !== rightBytes.length) return false;
  return timingSafeEqual(leftBytes, rightBytes);
}

export function isExpired(
  value: Date | string | number,
  now = Date.now(),
): boolean {
  return new Date(value).getTime() <= now;
}

function scryptOptions(N: number, r: number, p: number) {
  return { N, r, p, maxmem: SCRYPT_MAXMEM } as const;
}

export async function hashPassword(password: string): Promise<string> {
  if (!passwordSchema.safeParse(password).success) {
    throw new Error("invalid_password");
  }
  const salt = randomBytes(16);
  const digest = (await scrypt(
    password,
    salt,
    SCRYPT_KEY_LENGTH,
    scryptOptions(SCRYPT_N, SCRYPT_R, SCRYPT_P),
  )) as Buffer;
  return [
    PASSWORD_HASH_VERSION,
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString("base64url"),
    digest.toString("base64url"),
  ].join("$");
}

function parsePasswordHash(encoded: string): {
  N: number;
  r: number;
  p: number;
  salt: Buffer;
  digest: Buffer;
} | null {
  const parts = encoded.split("$");
  if (parts.length !== 6 || parts[0] !== PASSWORD_HASH_VERSION) return null;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (
    !Number.isSafeInteger(N) ||
    !Number.isSafeInteger(r) ||
    !Number.isSafeInteger(p) ||
    N < 2 ||
    N > SCRYPT_N ||
    (N & (N - 1)) !== 0 ||
    r < 1 ||
    r > SCRYPT_R ||
    p !== SCRYPT_P
  )
    return null;
  try {
    const salt = Buffer.from(parts[4]!, "base64url");
    const digest = Buffer.from(parts[5]!, "base64url");
    if (salt.length < 16 || digest.length !== SCRYPT_KEY_LENGTH) return null;
    return { N, r, p, salt, digest };
  } catch {
    return null;
  }
}

export async function verifyPassword(
  password: string,
  encoded: string,
): Promise<boolean> {
  const parsed = parsePasswordHash(encoded) ?? parsePasswordHash(DUMMY_HASH)!;
  const candidate = (await scrypt(
    typeof password === "string" ? password : "",
    parsed.salt,
    parsed.digest.length,
    scryptOptions(parsed.N, parsed.r, parsed.p),
  )) as Buffer;
  const matches = timingSafeEqual(candidate, parsed.digest);
  return parsePasswordHash(encoded) !== null && matches;
}

export function isValidBase64(value: string): boolean {
  if (
    !value ||
    value.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(value)
  ) {
    return false;
  }
  try {
    return Buffer.byteLength(value, "base64") > 0;
  } catch {
    return false;
  }
}

export function safeErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.length <= 160)
    return error.message;
  return "request_failed";
}
