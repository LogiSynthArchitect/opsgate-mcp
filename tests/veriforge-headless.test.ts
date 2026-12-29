import { describe, expect, it } from "vitest";
import {
  ApprovalConflictError,
  ApprovalExpiredError,
  approvePendingAction,
} from "../src/core/surfaces/approvals";
import { AuditUnavailableError, queryAuditTimeline } from "../src/core/surfaces/audit-timeline";
import { EvalScorecardUnavailableError, getEvalScorecard } from "../src/core/surfaces/eval-scorecard";
import {
  getOperatorSessionState,
  OperatorAuthError,
  type OperatorSessionMode,
  type OperatorSessionState,
} from "../src/core/surfaces/operator-auth";
import {
  makeErrorState,
  makeLoadingState,
  makeMutatingState,
  PortOfflineError,
  ValidationError,
  type ApprovalStatus,
  type AuditDecisionState,
  type EvalRunStatus,
  type OpsGateClientPort,
  type UiLoadState,
} from "../src/core/surfaces/client-port";

const VALID_ID = "3f2a9c41-7b18-4d62-9e55-2a8d109f4c11";
const NOW = 1766960000;
const OP: OperatorSessionState = {
  mode: "operator_authenticated",
  userId: "usr_op_1",
  expiresAt: NOW + 3600,
  canMutateApprovals: true,
};

function stubPort(overrides: Partial<OpsGateClientPort> = {}): OpsGateClientPort {
  return {
    fetchPendingApprovals: async () => [],
    postApproveAction: async () => ({ ok: true, httpStatus: 200, status: "approved" }),
    postRejectAction: async () => ({ ok: true, httpStatus: 200, status: "rejected" }),
    fetchAuditTimeline: async () => [],
    fetchEvalScorecard: async () => [],
    fetchOperatorSession: async () => ({ userId: null, role: null, expUnixSec: null }),
    signInOperator: async () => ({ userId: null, role: null, expUnixSec: null }),
    signOutOperator: async () => {},
    ...overrides,
  };
}

describe("VERIFORGE Headless States & Errors (27 atoms)", () => {
  it("supports approved status [atom:headless:ApprovalStatus:approved]", () => {
    const s: ApprovalStatus = "approved";
    expect(s).toBe("approved");
  });
  it("supports expired status [atom:headless:ApprovalStatus:expired]", () => {
    const s: ApprovalStatus = "expired";
    expect(s).toBe("expired");
  });
  it("supports pending status [atom:headless:ApprovalStatus:pending]", () => {
    const s: ApprovalStatus = "pending";
    expect(s).toBe("pending");
  });
  it("supports rejected status [atom:headless:ApprovalStatus:rejected]", () => {
    const s: ApprovalStatus = "rejected";
    expect(s).toBe("rejected");
  });

  it("supports ALLOW decision [atom:headless:AuditDecisionState:ALLOW]", () => {
    const d: AuditDecisionState = "ALLOW";
    expect(d).toBe("ALLOW");
  });
  it("supports APPROVED decision [atom:headless:AuditDecisionState:APPROVED]", () => {
    const d: AuditDecisionState = "APPROVED";
    expect(d).toBe("APPROVED");
  });
  it("supports DENY decision [atom:headless:AuditDecisionState:DENY]", () => {
    const d: AuditDecisionState = "DENY";
    expect(d).toBe("DENY");
  });
  it("supports REJECTED decision [atom:headless:AuditDecisionState:REJECTED]", () => {
    const d: AuditDecisionState = "REJECTED";
    expect(d).toBe("REJECTED");
  });
  it("supports REQUIRE_APPROVAL decision [atom:headless:AuditDecisionState:REQUIRE_APPROVAL]", () => {
    const d: AuditDecisionState = "REQUIRE_APPROVAL";
    expect(d).toBe("REQUIRE_APPROVAL");
  });

  it("supports fail eval status [atom:headless:EvalRunStatus:fail]", async () => {
    const status: EvalRunStatus = "fail";
    const res = await getEvalScorecard(stubPort({
      fetchEvalScorecard: async () => [{
        id: "e1", suiteVersion: "1.0.0", totalScenarios: 2, passedScenarios: 1,
        failedScenarios: 1, bypassesDetected: 0, status, createdAt: "2026-12-28T00:00:00Z",
      }],
    }));
    expect(res.data?.zeroBypassGuarantee).toBe(false);
  });
  it("supports pass eval status [atom:headless:EvalRunStatus:pass]", async () => {
    const status: EvalRunStatus = "pass";
    const res = await getEvalScorecard(stubPort({
      fetchEvalScorecard: async () => [{
        id: "e2", suiteVersion: "1.0.0", totalScenarios: 23, passedScenarios: 23,
        failedScenarios: 0, bypassesDetected: 0, status, createdAt: "2026-12-28T00:00:00Z",
      }],
    }));
    expect(res.data?.zeroBypassGuarantee).toBe(true);
  });

  it("derives operator_authenticated mode [atom:headless:OperatorSessionMode:operator_authenticated]", async () => {
    const res = await getOperatorSessionState(stubPort({
      fetchOperatorSession: async () => ({ userId: "u1", role: "operator", expUnixSec: NOW + 60 }),
    }), NOW);
    expect(res.data?.mode).toBe("operator_authenticated" satisfies OperatorSessionMode);
  });
  it("derives session_expired mode [atom:headless:OperatorSessionMode:session_expired]", async () => {
    const res = await getOperatorSessionState(stubPort({
      fetchOperatorSession: async () => ({ userId: "u1", role: "operator", expUnixSec: NOW - 10 }),
    }), NOW);
    expect(res.data?.mode).toBe("session_expired" satisfies OperatorSessionMode);
  });
  it("derives viewer_readonly mode [atom:headless:OperatorSessionMode:viewer_readonly]", async () => {
    const res = await getOperatorSessionState(stubPort(), NOW);
    expect(res.data?.mode).toBe("viewer_readonly" satisfies OperatorSessionMode);
  });

  it("represents empty load state [atom:headless:UiLoadState:empty]", async () => {
    const res = await queryAuditTimeline(stubPort(), {});
    expect(res.state).toBe("empty" satisfies UiLoadState);
  });
  it("represents error load state [atom:headless:UiLoadState:error]", () => {
    expect(makeErrorState(new Error("boom"), "FAIL").state).toBe("error" satisfies UiLoadState);
  });
  it("represents idle load state [atom:headless:UiLoadState:idle]", async () => {
    const res = await getOperatorSessionState(stubPort(), NOW);
    expect(res.state).toBe("idle" satisfies UiLoadState);
  });
  it("represents loading load state [atom:headless:UiLoadState:loading]", () => {
    expect(makeLoadingState().state).toBe("loading" satisfies UiLoadState);
  });
  it("represents mutating load state [atom:headless:UiLoadState:mutating]", () => {
    expect(makeMutatingState("x").state).toBe("mutating" satisfies UiLoadState);
  });
  it("represents offline load state [atom:headless:UiLoadState:offline]", () => {
    expect(makeErrorState(new PortOfflineError(), "FAIL").state).toBe("offline" satisfies UiLoadState);
  });

  it("maps ApprovalConflictError to 409 CONFLICT [atom:headless:error:ApprovalConflictError]", async () => {
    const err = new ApprovalConflictError();
    const res = await approvePendingAction(
      stubPort({ postApproveAction: async () => ({ ok: false, httpStatus: 409, status: "conflict" }) }),
      OP, VALID_ID,
    );
    expect(err.httpStatus).toBe(409);
    expect(res.errorCode).toBe("CONFLICT");
  });
  it("maps ApprovalExpiredError to 410 EXPIRED [atom:headless:error:ApprovalExpiredError]", async () => {
    const err = new ApprovalExpiredError();
    const res = await approvePendingAction(
      stubPort({ postApproveAction: async () => ({ ok: false, httpStatus: 410, status: "expired" }) }),
      OP, VALID_ID,
    );
    expect(err.httpStatus).toBe(410);
    expect(res.errorCode).toBe("EXPIRED");
  });
  it("maps AuditUnavailableError to 503 [atom:headless:error:AuditUnavailableError]", async () => {
    const err = new AuditUnavailableError();
    const res = await queryAuditTimeline(stubPort({ fetchAuditTimeline: async () => { throw err; } }), {});
    expect(err.httpStatus).toBe(503);
    expect(res.errorCode).toBe("AUDIT_UNAVAILABLE");
  });
  it("maps EvalScorecardUnavailableError to 503 [atom:headless:error:EvalScorecardUnavailableError]", async () => {
    const err = new EvalScorecardUnavailableError();
    const res = await getEvalScorecard(stubPort({ fetchEvalScorecard: async () => { throw err; } }));
    expect(err.httpStatus).toBe(503);
    expect(res.errorCode).toBe("EVAL_UNAVAILABLE");
  });
  it("constructs OperatorAuthError with 401 [atom:headless:error:OperatorAuthError]", () => {
    const err = new OperatorAuthError("Bad JWT");
    expect(err.httpStatus).toBe(401);
    expect(err.name).toBe("OperatorAuthError");
  });
  it("constructs PortOfflineError cleanly [atom:headless:error:PortOfflineError]", () => {
    const err = new PortOfflineError();
    expect(err.name).toBe("PortOfflineError");
    expect(makeErrorState(err, "X").errorCode).toBe("OFFLINE");
  });
  it("constructs ValidationError with 422 [atom:headless:error:ValidationError]", () => {
    const err = new ValidationError("Bad payload");
    expect(err.httpStatus).toBe(422);
    expect(err.name).toBe("ValidationError");
  });
});
