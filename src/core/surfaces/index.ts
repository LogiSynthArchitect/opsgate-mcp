// Public Layer-5 Headless Client Facade barrel for Stage 3 HEADCRAFT UI.
// Zero fetch, zero DOM globals, zero UI framework imports.

/** @internal */
export {
  makeLoadingState,
  makeMutatingState,
  PortOfflineError,
  ValidationError,
  type ApprovalItemRecord,
  type AuditEntryRecord,
  type EvalRunRecord,
  type MutationAck,
  type OpsGateClientPort,
  type RawOperatorSession,
  type SurfaceViewState,
  type UiLoadState,
} from "./client-port";

/** @internal */
export {
  ApprovalConflictError,
  ApprovalExpiredError,
  approvePendingAction,
  listPendingApprovals,
  rejectPendingAction,
  type ApprovalStatus,
  type ApprovalsViewData,
  type PendingApprovalItem,
} from "./approvals";

/** @internal */
export {
  AuditUnavailableError,
  queryAuditTimeline,
  type AuditDecisionState,
  type AuditTimelineEntry,
} from "./audit-timeline";

/** @internal */
export {
  EvalScorecardUnavailableError,
  getEvalScorecard,
  type EvalRunStatus,
  type EvalScorecardSummary,
  type EvalScorecardView,
} from "./eval-scorecard";

/** @internal */
export {
  authenticateOperator,
  getOperatorSessionState,
  OperatorAuthError,
  signOutOperator,
  type OperatorSessionMode,
  type OperatorSessionState,
} from "./operator-auth";
