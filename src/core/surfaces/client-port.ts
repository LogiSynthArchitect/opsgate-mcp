export type UiLoadState = "idle" | "loading" | "mutating" | "error" | "empty" | "offline";

export type ApprovalStatus = "pending" | "approved" | "rejected" | "expired";
export type AuditDecisionState = "ALLOW" | "REQUIRE_APPROVAL" | "DENY" | "APPROVED" | "REJECTED";
export type EvalRunStatus = "pass" | "fail";

export interface SurfaceViewState<T> {
  state: UiLoadState;
  data: T | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export interface ApprovalItemRecord {
  id: string;
  actionType: string;
  targetTable: string;
  targetId: string | null;
  amountCents: number | null;
  payloadRedacted: Record<string, unknown>;
  ruleId: string;
  status: ApprovalStatus;
  expiresAt: string;
  decisionReason: string | null;
  createdAt: string;
}

export interface AuditEntryRecord {
  id: string;
  requestId: string;
  actorId: string;
  commandId: string;
  eventId: string;
  toolName: string;
  decision: AuditDecisionState;
  ruleId: string;
  policyVersion: string;
  argsHash: string;
  summaryRedacted: Record<string, unknown>;
  createdAt: string;
}

export interface EvalRunRecord {
  id: string;
  suiteVersion: string;
  totalScenarios: number;
  passedScenarios: number;
  failedScenarios: number;
  bypassesDetected: number;
  status: EvalRunStatus;
  createdAt: string;
}

export interface RawOperatorSession {
  userId: string | null;
  role: string | null;
  expUnixSec: number | null;
  expired?: boolean;
}

export interface MutationAck {
  ok: boolean;
  httpStatus: number;
  status: string;
}

export interface OpsGateClientPort {
  fetchPendingApprovals(statusFilter?: ApprovalStatus): Promise<ApprovalItemRecord[]>;
  postApproveAction(requestId: string, decisionReason?: string): Promise<MutationAck>;
  postRejectAction(requestId: string, decisionReason: string): Promise<MutationAck>;
  fetchAuditTimeline(filters: {
    decision?: AuditDecisionState;
    toolName?: string;
    requestId?: string;
    limit: number;
  }): Promise<AuditEntryRecord[]>;
  fetchEvalScorecard(): Promise<EvalRunRecord[]>;
  fetchOperatorSession(): Promise<RawOperatorSession>;
  signInOperator(email: string, password: string): Promise<RawOperatorSession>;
  signOutOperator(): Promise<void>;
}

export class PortOfflineError extends Error {
  constructor(message = "Network unavailable. Showing offline state.") {
    super(message);
    this.name = "PortOfflineError";
  }
}

export class ValidationError extends Error {
  readonly httpStatus = 422;

  constructor(message = "Request validation failed.") {
    super(message);
    this.name = "ValidationError";
  }
}

/** @internal */
export function makeLoadingState<T>(): SurfaceViewState<T> {
  return { state: "loading", data: null, errorCode: null, errorMessage: null };
}

/** @internal */
export function makeMutatingState<T>(currentData: T | null = null): SurfaceViewState<T> {
  return { state: "mutating", data: currentData, errorCode: null, errorMessage: null };
}

/** @internal */
export function makeErrorState<T>(err: unknown, fallbackCode: string): SurfaceViewState<T> {
  if (err instanceof PortOfflineError) {
    return { state: "offline", data: null, errorCode: "OFFLINE", errorMessage: err.message };
  }
  const msg = err instanceof Error ? err.message : "Unexpected client facade error.";
  const code = fallbackCode || (err instanceof Error && err.name ? err.name : "ERROR");
  return { state: "error", data: null, errorCode: code, errorMessage: msg };
}

/** @internal */
export function sortNewestFirst<T extends { createdAt: string }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    const tb = Date.parse(b.createdAt);
    const ta = Date.parse(a.createdAt);
    const nb = Number.isNaN(tb) ? 0 : tb;
    const na = Number.isNaN(ta) ? 0 : ta;
    return nb - na;
  });
}
