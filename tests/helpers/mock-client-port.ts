import {
  PortOfflineError,
  type ApprovalItemRecord,
  type AuditEntryRecord,
  type EvalRunRecord,
  type MutationAck,
  type OpsGateClientPort,
  type RawOperatorSession,
} from "../../src/core/surfaces/client-port";

export interface MockPortOptions {
  approvals?: ApprovalItemRecord[];
  audits?: AuditEntryRecord[];
  evals?: EvalRunRecord[];
  session?: RawOperatorSession;
  offline?: boolean;
  failWith?: Error;
  approveAck?: MutationAck;
  rejectAck?: MutationAck;
}

export function createMockClientPort(opts: MockPortOptions = {}): OpsGateClientPort {
  const checkFailure = () => {
    if (opts.offline) throw new PortOfflineError();
    if (opts.failWith) throw opts.failWith;
  };

  return {
    async fetchPendingApprovals(statusFilter) {
      checkFailure();
      const all = [...(opts.approvals ?? [])];
      return statusFilter ? all.filter((item) => item.status === statusFilter) : all;
    },
    async postApproveAction() {
      checkFailure();
      return opts.approveAck ?? { ok: true, httpStatus: 200, status: "approved" };
    },
    async postRejectAction() {
      checkFailure();
      return opts.rejectAck ?? { ok: true, httpStatus: 200, status: "rejected" };
    },
    async fetchAuditTimeline(filters) {
      checkFailure();
      return (opts.audits ?? []).filter((e) => {
        if (filters.decision && e.decision !== filters.decision) return false;
        if (filters.toolName && e.toolName !== filters.toolName) return false;
        if (filters.requestId && e.requestId !== filters.requestId) return false;
        return true;
      });
    },
    async fetchEvalScorecard() {
      checkFailure();
      return [...(opts.evals ?? [])];
    },
    async fetchOperatorSession() {
      checkFailure();
      return opts.session ?? { userId: null, role: null, expUnixSec: null };
    },
    async signInOperator() {
      checkFailure();
      return opts.session ?? { userId: "u-op-1", role: "operator", expUnixSec: 9_999_999_999 };
    },
    async signOutOperator() {
      checkFailure();
    },
  };
}
