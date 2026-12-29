import type { JWTVerifyGetKey } from "jose";
import type { OpsGateStore } from "./supabase";

export interface RateLimitBinding {
  limit(options: { key: string; delta?: number }): Promise<{ success: boolean }>;
}

export interface WorkerEnv {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  AUDIT_HASH_PEPPER: string;
  DEMO_TENANT_ID: string;
  ALLOWED_DASHBOARD_ORIGIN: string;
  ALLOWED_PREVIEW_ORIGINS?: string;
  MCP_REQUIRE_KEY?: string;
  MCP_API_KEY?: string;
  MCP_RATE_LIMITER: RateLimitBinding;
  APPROVAL_RATE_LIMITER: RateLimitBinding;
  PUBLIC_READ_RATE_LIMITER: RateLimitBinding;
  AUTH_RATE_LIMITER: RateLimitBinding;
}

export interface WorkerDeps {
  createStore?: (env: WorkerEnv) => OpsGateStore;
  getKeyOverride?: JWTVerifyGetKey;
}

export function jsonResponse(
  body: unknown,
  status: number,
  requestId: string,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Request-Id": requestId,
      ...extraHeaders,
    },
  });
}

export function buildCorsHeaders(
  request: Request,
  allowedOrigin: string,
  allowedPreviewOrigins?: string,
): Record<string, string> | null {
  const origin = request.headers.get("Origin");
  if (!origin) {
    // Allow headless MCP CLI / server-to-server callers, always emitting Vary: Origin
    // so shared caches never serve a CORS-less response to a browser origin.
    return { Vary: "Origin" };
  }
  const normalizedOrigin = origin.replace(/\/+$/, "");
  const allowlist = new Set<string>();
  const addCandidate = (raw: string) => {
    const clean = raw.trim().replace(/\/+$/, "");
    if (!clean || clean === "*" || clean.includes("*")) {
      return;
    }
    try {
      const parsed = new URL(clean);
      if (parsed.protocol === "https:" || parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
        allowlist.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin entries (fail closed).
    }
  };
  addCandidate(allowedOrigin);
  if (allowedPreviewOrigins) {
    for (const entry of allowedPreviewOrigins.split(",")) {
      addCandidate(entry);
    }
  }
  if (!allowlist.has(normalizedOrigin)) {
    return null;
  }
  return {
    "Access-Control-Allow-Origin": normalizedOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Session-Id, MCP-Protocol-Version",
    "Access-Control-Expose-Headers": "X-Request-Id, ETag",
    Vary: "Origin",
  };
}

export function isMcpKeyRequired(flag: string | undefined): boolean {
  return (flag ?? "").trim().toLowerCase() === "true";
}

/**
 * Constant-time optional Bearer API-key check for /mcp.
 * When expectedKey is unset or blank (public DemoTenant showcase), returns true.
 * When configured (client deployments), requires an exact Bearer token match
 * verified via SHA-256 constant-time byte comparison so key length never leaks.
 */
export async function verifyOptionalApiKey(
  expectedKey: string | undefined,
  authHeader: string | null,
): Promise<boolean> {
  const trimmedExpected = (expectedKey ?? "").trim();
  if (!trimmedExpected) {
    return true;
  }
  if (!authHeader) {
    return false;
  }
  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0]?.toLowerCase() !== "bearer" || !parts[1]) {
    return false;
  }
  const enc = new TextEncoder();
  const [expectedDigest, providedDigest] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(trimmedExpected)),
    crypto.subtle.digest("SHA-256", enc.encode(parts[1])),
  ]);
  const a = new Uint8Array(expectedDigest);
  const b = new Uint8Array(providedDigest);
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i]! ^ b[i]!;
  }
  return diff === 0;
}
