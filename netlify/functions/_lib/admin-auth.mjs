import crypto from "node:crypto";

const TOKEN_SECRET_PREFIX = "wuh-moonfire-admin-v1:";
const DEFAULT_TTL_SECONDS = 4 * 60 * 60; // 4 hours

function sha256Buffer(text) {
  return crypto.createHash("sha256").update(String(text), "utf8").digest();
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), "utf8");
  return buf.toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function base64UrlDecode(str) {
  const normalized = String(str).replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, "base64").toString("utf8");
}

export function getAdminPassword(env = process.env) {
  const raw = String(env.ADMIN_PASSWORD || "").trim();
  if (!raw || raw === "change_this_to_strong_admin_password") return "";
  return raw;
}

export function verifyAdminPassword(candidate, expectedPassword) {
  if (!candidate || !expectedPassword) return false;
  const a = sha256Buffer(String(candidate));
  const b = sha256Buffer(String(expectedPassword));
  return crypto.timingSafeEqual(a, b);
}

function signPayload(payloadB64, adminPassword) {
  const key = sha256Buffer(`${TOKEN_SECRET_PREFIX}${adminPassword}`);
  const sig = crypto.createHmac("sha256", key).update(payloadB64).digest();
  return base64UrlEncode(sig);
}

export function createAdminToken(
  adminPassword,
  ttlSeconds = DEFAULT_TTL_SECONDS,
  nowSec = Math.floor(Date.now() / 1000),
) {
  const payload = {
    role: "admin",
    iat: nowSec,
    exp: nowSec + ttlSeconds,
    nonce: crypto.randomBytes(8).toString("hex"),
  };
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const sigB64 = signPayload(payloadB64, adminPassword);
  return `${payloadB64}.${sigB64}`;
}

export function verifyAdminToken(token, adminPassword, nowSec = Math.floor(Date.now() / 1000)) {
  if (!token || !adminPassword) return false;
  const parts = String(token).trim().split(".");
  if (parts.length !== 2) return false;

  const [payloadB64, providedSig] = parts;
  const expectedSig = signPayload(payloadB64, adminPassword);
  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return false;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(payloadB64));
    if (payload?.role !== "admin") return false;
    if (typeof payload.exp !== "number" || payload.exp <= nowSec) return false;
    return true;
  } catch {
    return false;
  }
}
