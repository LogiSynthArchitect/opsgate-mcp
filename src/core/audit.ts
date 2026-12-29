const SENSITIVE_KEY_PARTS = [
  "authorization",
  "bearer",
  "token",
  "jwt",
  "secret",
  "password",
  "apikey",
  "api_key",
  "cookie",
  "pepper",
];

const EMAIL_RE = /\b([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const BARE_JWT_RE = /eyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}/g;

/** @internal */
export function maskEmail(value: string): string {
  return value.replace(EMAIL_RE, (_m, first: string, domain: string) => `${first}***@${domain}`);
}

function isSensitiveKey(key: string): boolean {
  const low = key.toLowerCase();
  return SENSITIVE_KEY_PARTS.some((part) => low.includes(part));
}

/** @internal */
export function redactSummary(value: unknown, depth = 0): unknown {
  if (depth > 6) {
    return "[REDACTED_DEPTH]";
  }
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === "string") {
    return maskEmail(
      value.replace(BEARER_RE, "Bearer [REDACTED]").replace(BARE_JWT_RE, "[REDACTED_JWT]"),
    ).slice(0, 512);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => redactSummary(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 40)) {
      if (isSensitiveKey(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactSummary(v, depth + 1);
      }
    }
    return out;
  }
  return "[REDACTED]";
}

/** @internal */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalJson(v)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
  return `{${entries.join(",")}}`;
}

function toHex(bytes: ArrayBuffer): string {
  const arr = new Uint8Array(bytes);
  let out = "";
  for (let i = 0; i < arr.length; i += 1) {
    out += arr[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

/** @internal */
export function assertValidPepper(pepper: string | undefined): string {
  if (!pepper || typeof pepper !== "string") {
    throw new Error("AUDIT_HASH_PEPPER is missing");
  }
  const byteLength = new TextEncoder().encode(pepper).byteLength;
  if (byteLength < 32) {
    throw new Error("AUDIT_HASH_PEPPER must be at least 32 bytes");
  }
  return pepper;
}

/** @internal */
export async function computeArgsHash(pepper: string | undefined, payload: unknown): Promise<string> {
  const validPepper = assertValidPepper(pepper);
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(validPepper),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(canonicalJson(payload)));
  return `v1:${toHex(sig)}`;
}
