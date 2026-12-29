import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { JwtClaimsSchema } from "./schemas";

export interface JwtVerifyConfig {
  supabaseUrl: string;
  jwksCacheMaxAgeMs?: number;
  jwksCooldownMs?: number;
  getKeyOverride?: JWTVerifyGetKey;
}

export interface VerifiedOperator {
  userId: string;
  issuer: string;
  exp: number;
  token: string;
}

export interface JwtVerificationFailure {
  ok: false;
  httpStatus: 401 | 403 | 503;
  reasonCode: string;
  message: string;
}

export interface JwtVerificationSuccess {
  ok: true;
  operator: VerifiedOperator;
}

export type JwtVerificationResult = JwtVerificationSuccess | JwtVerificationFailure;

const jwksCache = new Map<string, JWTVerifyGetKey>();

function getRemoteJwks(supabaseUrl: string, cacheMaxAgeMs: number, cooldownMs: number): JWTVerifyGetKey {
  const key = `${supabaseUrl}|${cacheMaxAgeMs}|${cooldownMs}`;
  const existing = jwksCache.get(key);
  if (existing) {
    return existing;
  }
  const jwksUrl = new URL("/auth/v1/.well-known/jwks.json", supabaseUrl);
  const remote = createRemoteJWKSet(jwksUrl, {
    cacheMaxAge: cacheMaxAgeMs,
    cooldownDuration: cooldownMs,
  });
  jwksCache.set(key, remote);
  return remote;
}

/** @internal */
export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) {
    return null;
  }
  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0]?.toLowerCase() !== "bearer" || !parts[1]) {
    return null;
  }
  return parts[1];
}

/** @internal */
export async function verifyOperatorJwt(
  token: string | null,
  config: JwtVerifyConfig,
): Promise<JwtVerificationResult> {
  if (!token) {
    return {
      ok: false,
      httpStatus: 401,
      reasonCode: "MISSING_TOKEN",
      message: "Operator Bearer JWT is required.",
    };
  }

  const normalizedBase = config.supabaseUrl.replace(/\/+$/, "");
  const expectedIssuer = `${normalizedBase}/auth/v1`;
  const getKey =
    config.getKeyOverride ??
    getRemoteJwks(
      normalizedBase,
      config.jwksCacheMaxAgeMs ?? 300_000,
      config.jwksCooldownMs ?? 30_000,
    );

  let payload: unknown;
  try {
    const verified = await jwtVerify(token, getKey, {
      algorithms: ["ES256", "RS256"],
      issuer: expectedIssuer,
      audience: "authenticated",
    });
    payload = verified.payload;
  } catch (err) {
    const errName = err instanceof Error ? err.name : "";
    const errMsg = err instanceof Error ? err.message : "";
    if (errName === "TypeError" || errName === "TimeoutError" || errName === "JWKSTimeout" || /fetch failed|JWKS.*timeout/i.test(errMsg)) {
      return {
        ok: false,
        httpStatus: 503,
        reasonCode: "JWKS_UNAVAILABLE",
        message: "Identity provider signing keys are temporarily unavailable.",
      };
    }
    return {
      ok: false,
      httpStatus: 401,
      reasonCode: "INVALID_JWT",
      message: "JWT signature, issuer, audience, algorithm, or expiry verification failed.",
    };
  }

  const parsed = JwtClaimsSchema.safeParse(payload);
  if (!parsed.success) {
    return {
      ok: false,
      httpStatus: 401,
      reasonCode: "INVALID_CLAIMS",
      message: "JWT claims failed schema validation.",
    };
  }

  // Strictly check app_metadata.role === 'operator'. Never trust user_metadata or top-level role.
  if (parsed.data.app_metadata?.role !== "operator") {
    return {
      ok: false,
      httpStatus: 403,
      reasonCode: "OPERATOR_ROLE_REQUIRED",
      message: "Authenticated token lacks operator role in app_metadata.",
    };
  }

  return {
    ok: true,
    operator: {
      userId: parsed.data.sub,
      issuer: parsed.data.iss,
      exp: parsed.data.exp,
      token,
    },
  };
}
