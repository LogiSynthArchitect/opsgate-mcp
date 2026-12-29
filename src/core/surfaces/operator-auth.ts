import {
  makeErrorState,
  type OpsGateClientPort,
  type RawOperatorSession,
  type SurfaceViewState,
} from "./client-port";

export type OperatorSessionMode = "viewer_readonly" | "operator_authenticated" | "session_expired";

export interface OperatorSessionState {
  mode: OperatorSessionMode;
  userId: string | null;
  expiresAt: number | null;
  canMutateApprovals: boolean;
}

export class OperatorAuthError extends Error {
  readonly httpStatus = 401;

  constructor(message = "Valid operator credentials are required.") {
    super(message);
    this.name = "OperatorAuthError";
  }
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function deriveSession(raw: RawOperatorSession, nowUnixSec: number): OperatorSessionState {
  if (raw.expired === true || (raw.expUnixSec !== null && raw.expUnixSec <= nowUnixSec)) {
    return {
      mode: "session_expired",
      userId: null,
      expiresAt: raw.expUnixSec,
      canMutateApprovals: false,
    };
  }
  if (!raw.userId) {
    return {
      mode: "viewer_readonly",
      userId: null,
      expiresAt: null,
      canMutateApprovals: false,
    };
  }
  const isOperator = raw.role === "operator";
  return {
    mode: isOperator ? "operator_authenticated" : "viewer_readonly",
    userId: raw.userId,
    expiresAt: raw.expUnixSec,
    canMutateApprovals: isOperator,
  };
}

/** @command */
export async function authenticateOperator(
  port: OpsGateClientPort,
  email: string,
  password: string,
  nowUnixSec: number = Math.floor(Date.now() / 1000),
): Promise<SurfaceViewState<OperatorSessionState>> {
  const trimmedEmail = (email ?? "").trim().toLowerCase();
  if (!SIMPLE_EMAIL_RE.test(trimmedEmail)) {
    return makeErrorState<OperatorSessionState>(
      new OperatorAuthError("Enter a valid operator email address."),
      "INVALID_EMAIL",
    );
  }
  if (typeof password !== "string" || password.length < 8) {
    return makeErrorState<OperatorSessionState>(
      new OperatorAuthError("Password must be at least 8 characters."),
      "INVALID_PASSWORD",
    );
  }
  try {
    const raw = await port.signInOperator(trimmedEmail, password);
    return {
      state: "idle",
      data: deriveSession(raw, nowUnixSec),
      errorCode: null,
      errorMessage: null,
    };
  } catch (err) {
    return makeErrorState<OperatorSessionState>(err, "AUTH_FAILED");
  }
}

/** @command */
export async function signOutOperator(
  port: OpsGateClientPort,
): Promise<SurfaceViewState<OperatorSessionState>> {
  try {
    await port.signOutOperator();
    return {
      state: "idle",
      data: { mode: "viewer_readonly", userId: null, expiresAt: null, canMutateApprovals: false },
      errorCode: null,
      errorMessage: null,
    };
  } catch (err) {
    return makeErrorState<OperatorSessionState>(err, "SIGN_OUT_FAILED");
  }
}

/** @query */
export async function getOperatorSessionState(
  port: OpsGateClientPort,
  nowUnixSec: number = Math.floor(Date.now() / 1000),
): Promise<SurfaceViewState<OperatorSessionState>> {
  try {
    const raw = await port.fetchOperatorSession();
    return {
      state: "idle",
      data: deriveSession(raw, nowUnixSec),
      errorCode: null,
      errorMessage: null,
    };
  } catch (err) {
    return makeErrorState<OperatorSessionState>(err, "SESSION_CHECK_FAILED");
  }
}
