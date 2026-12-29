import { ApproveActionBodySchema, RejectActionBodySchema, UuidSchema } from "../schemas";
import {
  makeErrorState,
  sortNewestFirst,
  ValidationError,
  type ApprovalItemRecord,
  type ApprovalStatus,
  type MutationAck,
  type OpsGateClientPort,
  type SurfaceViewState,
} from "./client-port";
import type { OperatorSessionState } from "./operator-auth";

export type { ApprovalStatus } from "./client-port";
export type PendingApprovalItem = ApprovalItemRecord;

export interface ApprovalsViewData {
  items: PendingApprovalItem[];
  canMutate: boolean;
}

export class ApprovalConflictError extends Error {
  readonly httpStatus = 409;

  constructor(message = "Approval request is already resolved or target is stale.") {
    super(message);
    this.name = "ApprovalConflictError";
  }
}

export class ApprovalExpiredError extends Error {
  readonly httpStatus = 410;

  constructor(message = "Approval request has passed its 24 hour expiry period.") {
    super(message);
    this.name = "ApprovalExpiredError";
  }
}

/** @query */
export async function listPendingApprovals(
  port: OpsGateClientPort,
  session: OperatorSessionState,
  statusFilter?: ApprovalStatus,
): Promise<SurfaceViewState<ApprovalsViewData>> {
  try {
    const raw = await port.fetchPendingApprovals(statusFilter);
    const filtered = statusFilter ? raw.filter((item) => item.status === statusFilter) : raw;
    const sorted = sortNewestFirst(filtered);
    return {
      state: sorted.length === 0 ? "empty" : "idle",
      data: { items: sorted, canMutate: session.canMutateApprovals },
      errorCode: null,
      errorMessage: null,
    };
  } catch (err) {
    return makeErrorState<ApprovalsViewData>(err, "APPROVALS_LOAD_FAILED");
  }
}

/** @command */
export async function approvePendingAction(
  port: OpsGateClientPort,
  session: OperatorSessionState,
  requestId: string,
  decisionReason?: string,
): Promise<SurfaceViewState<MutationAck>> {
  if (!session.canMutateApprovals) {
    return {
      state: "error",
      data: null,
      errorCode: "OPERATOR_ROLE_REQUIRED",
      errorMessage: "Sign in as an authorized human operator to approve requests.",
    };
  }
  const idParsed = UuidSchema.safeParse(requestId);
  if (!idParsed.success) {
    return makeErrorState<MutationAck>(new ValidationError("Invalid approval request identifier."), "INVALID_ID");
  }
  const bodyParsed = ApproveActionBodySchema.safeParse(
    decisionReason === undefined ? {} : { decision_reason: decisionReason },
  );
  if (!bodyParsed.success) {
    return makeErrorState<MutationAck>(new ValidationError("Approval decision reason failed validation."), "VALIDATION_ERROR");
  }
  try {
    const ack = await port.postApproveAction(idParsed.data, bodyParsed.data.decision_reason);
    if (ack.httpStatus === 410) {
      return makeErrorState<MutationAck>(new ApprovalExpiredError(), "EXPIRED");
    }
    if (ack.httpStatus === 409) {
      return makeErrorState<MutationAck>(new ApprovalConflictError(), "CONFLICT");
    }
    if (!ack.ok) {
      return makeErrorState<MutationAck>(new Error(`Approve failed with HTTP ${ack.httpStatus}`), "APPROVE_FAILED");
    }
    return { state: "idle", data: ack, errorCode: null, errorMessage: null };
  } catch (err) {
    return makeErrorState<MutationAck>(err, "APPROVE_FAILED");
  }
}

/** @command */
export async function rejectPendingAction(
  port: OpsGateClientPort,
  session: OperatorSessionState,
  requestId: string,
  decisionReason: string,
): Promise<SurfaceViewState<MutationAck>> {
  if (!session.canMutateApprovals) {
    return {
      state: "error",
      data: null,
      errorCode: "OPERATOR_ROLE_REQUIRED",
      errorMessage: "Sign in as an authorized human operator to reject requests.",
    };
  }
  const idParsed = UuidSchema.safeParse(requestId);
  if (!idParsed.success) {
    return makeErrorState<MutationAck>(new ValidationError("Invalid approval request identifier."), "INVALID_ID");
  }
  const bodyParsed = RejectActionBodySchema.safeParse({ decision_reason: decisionReason });
  if (!bodyParsed.success) {
    return makeErrorState<MutationAck>(
      new ValidationError("Non-empty decision reason is required to reject an approval request."),
      "REASON_REQUIRED",
    );
  }
  try {
    const ack = await port.postRejectAction(idParsed.data, bodyParsed.data.decision_reason);
    if (ack.httpStatus === 410) {
      return makeErrorState<MutationAck>(new ApprovalExpiredError(), "EXPIRED");
    }
    if (ack.httpStatus === 409) {
      return makeErrorState<MutationAck>(new ApprovalConflictError(), "CONFLICT");
    }
    if (!ack.ok) {
      return makeErrorState<MutationAck>(new Error(`Reject failed with HTTP ${ack.httpStatus}`), "REJECT_FAILED");
    }
    return { state: "idle", data: ack, errorCode: null, errorMessage: null };
  } catch (err) {
    return makeErrorState<MutationAck>(err, "REJECT_FAILED");
  }
}
