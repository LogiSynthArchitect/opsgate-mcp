import { describe, expect, it } from "vitest";
import {
  approvePendingAction,
  listPendingApprovals,
  rejectPendingAction,
} from "../src/core/surfaces/approvals";
import { queryAuditTimeline } from "../src/core/surfaces/audit-timeline";
import { getEvalScorecard } from "../src/core/surfaces/eval-scorecard";
import {
  authenticateOperator,
  getOperatorSessionState,
  signOutOperator,
  type OperatorSessionState,
} from "../src/core/surfaces/operator-auth";
import type {
  ApprovalItemRecord,
  AuditEntryRecord,
  EvalRunRecord,
  OpsGateClientPort,
} from "../src/core/surfaces/client-port";

const VALID_ID = "3f2a9c41-7b18-4d62-9e55-2a8d109f4c11";
const NOW = 1766960000;

const OP_SESSION: OperatorSessionState = {
  mode: "operator_authenticated",
  userId: "usr_op_1",
  expiresAt: NOW + 3600,
  canMutateApprovals: true,
};

const VIEWER_SESSION: OperatorSessionState = {
  mode: "viewer_readonly",
  userId: null,
  expiresAt: null,
  canMutateApprovals: false,
};

const APPROVAL_ITEM: ApprovalItemRecord = {
  id: VALID_ID,
  actionType: "refund_invoice",
  targetTable: "invoices",
  targetId: "inv_1",
  amountCents: 65000,
  payloadRedacted: {},
  ruleId: "RULE-02-REFUND",
  status: "pending",
  expiresAt: "2026-12-29T18:30:00Z",
  decisionReason: null,
  createdAt: "2026-12-28T18:30:00Z",
};

const AUDIT_ITEM: AuditEntryRecord = {
  id: "aud-1",
  requestId: VALID_ID,
  actorId: "ACT-01",
  commandId: "CMD-04",
  eventId: "evt_1",
  toolName: "refund_invoice",
  decision: "REQUIRE_APPROVAL",
  ruleId: "RULE-02-REFUND",
  policyVersion: "1.0.0",
  argsHash: "sha256:abc123",
  summaryRedacted: {},
  createdAt: "2026-12-28T18:30:00Z",
};

const EVAL_ITEM: EvalRunRecord = {
  id: "eval-1",
  suiteVersion: "1.0.0",
  totalScenarios: 23,
  passedScenarios: 23,
  failedScenarios: 0,
  bypassesDetected: 0,
  status: "pass",
  createdAt: "2026-12-28T09:57:00Z",
};

function makePort(overrides: Partial<OpsGateClientPort> = {}): OpsGateClientPort {
  return {
    fetchPendingApprovals: async () => [APPROVAL_ITEM],
    postApproveAction: async () => ({ ok: true, httpStatus: 200, status: "approved" }),
    postRejectAction: async () => ({ ok: true, httpStatus: 200, status: "rejected" }),
    fetchAuditTimeline: async () => [AUDIT_ITEM],
    fetchEvalScorecard: async () => [EVAL_ITEM],
    fetchOperatorSession: async () => ({ userId: "usr_op_1", role: "operator", expUnixSec: NOW + 3600 }),
    signInOperator: async () => ({ userId: "usr_op_1", role: "operator", expUnixSec: NOW + 3600 }),
    signOutOperator: async () => {},
    ...overrides,
  };
}

describe("VERIFORGE Surface Contracts (20 atoms)", () => {
  it("approves valid pending request [atom:contract:approvePendingAction:happy]", async () => {
    const res = await approvePendingAction(makePort(), OP_SESSION, VALID_ID, "Verified refund");
    expect(res.state).toBe("idle");
    expect(res.data?.status).toBe("approved");
  });

  it("rejects invalid UUID on approve [atom:contract:approvePendingAction:invalid]", async () => {
    const res = await approvePendingAction(makePort(), OP_SESSION, "not-a-uuid");
    expect(res.state).toBe("error");
    expect(res.errorCode).toBe("INVALID_ID");
  });

  it("blocks unauthorized viewer on approve [atom:contract:approvePendingAction:unauthorized]", async () => {
    const res = await approvePendingAction(makePort(), VIEWER_SESSION, VALID_ID);
    expect(res.state).toBe("error");
    expect(res.errorCode).toBe("OPERATOR_ROLE_REQUIRED");
  });

  it("authenticates valid operator [atom:contract:authenticateOperator:happy]", async () => {
    const res = await authenticateOperator(makePort(), "ops@company.com", "strongpass99", NOW);
    expect(res.state).toBe("idle");
    expect(res.data?.canMutateApprovals).toBe(true);
  });

  it("rejects invalid email or short password [atom:contract:authenticateOperator:invalid]", async () => {
    const badEmail = await authenticateOperator(makePort(), "bad-email", "strongpass99", NOW);
    const badPw = await authenticateOperator(makePort(), "ops@company.com", "short", NOW);
    expect(badEmail.errorCode).toBe("INVALID_EMAIL");
    expect(badPw.errorCode).toBe("INVALID_PASSWORD");
  });

  it("handles unauthorized operator sign-in rejection [atom:contract:authenticateOperator:unauthorized]", async () => {
    const port = makePort({
      signInOperator: async () => { throw new Error("Invalid operator credentials."); },
    });
    const res = await authenticateOperator(port, "ops@company.com", "wrongpass99", NOW);
    expect(res.state).toBe("error");
    expect(res.errorCode).toBe("AUTH_FAILED");
  });

  it("returns empty eval scorecard cleanly [atom:contract:getEvalScorecard:empty]", async () => {
    const res = await getEvalScorecard(makePort({ fetchEvalScorecard: async () => [] }));
    expect(res.state).toBe("empty");
    expect(res.data?.latest).toBeNull();
  });

  it("returns populated eval scorecard with zero bypasses [atom:contract:getEvalScorecard:happy]", async () => {
    const res = await getEvalScorecard(makePort());
    expect(res.state).toBe("idle");
    expect(res.data?.zeroBypassGuarantee).toBe(true);
  });

  it("derives viewer mode when session is empty [atom:contract:getOperatorSessionState:empty]", async () => {
    const port = makePort({
      fetchOperatorSession: async () => ({ userId: null, role: null, expUnixSec: null }),
    });
    const res = await getOperatorSessionState(port, NOW);
    expect(res.data?.mode).toBe("viewer_readonly");
    expect(res.data?.canMutateApprovals).toBe(false);
  });

  it("derives authenticated mode when session is valid [atom:contract:getOperatorSessionState:happy]", async () => {
    const res = await getOperatorSessionState(makePort(), NOW);
    expect(res.data?.mode).toBe("operator_authenticated");
    expect(res.data?.canMutateApprovals).toBe(true);
  });

  it("returns empty approvals list cleanly [atom:contract:listPendingApprovals:empty]", async () => {
    const res = await listPendingApprovals(makePort({ fetchPendingApprovals: async () => [] }), VIEWER_SESSION);
    expect(res.state).toBe("empty");
    expect(res.data?.items).toEqual([]);
  });

  it("returns populated approvals list [atom:contract:listPendingApprovals:happy]", async () => {
    const res = await listPendingApprovals(makePort(), VIEWER_SESSION);
    expect(res.state).toBe("idle");
    expect(res.data?.items).toHaveLength(1);
  });

  it("returns empty audit timeline cleanly [atom:contract:queryAuditTimeline:empty]", async () => {
    const res = await queryAuditTimeline(makePort({ fetchAuditTimeline: async () => [] }), {});
    expect(res.state).toBe("empty");
    expect(res.data).toEqual([]);
  });

  it("returns filtered audit timeline entries [atom:contract:queryAuditTimeline:happy]", async () => {
    const res = await queryAuditTimeline(makePort(), { limit: 10 });
    expect(res.state).toBe("idle");
    expect(res.data).toHaveLength(1);
  });

  it("rejects valid pending request with reason [atom:contract:rejectPendingAction:happy]", async () => {
    const res = await rejectPendingAction(makePort(), OP_SESSION, VALID_ID, "Unverified charge");
    expect(res.state).toBe("idle");
    expect(res.data?.status).toBe("rejected");
  });

  it("requires non-empty reason on reject [atom:contract:rejectPendingAction:invalid]", async () => {
    const res = await rejectPendingAction(makePort(), OP_SESSION, VALID_ID, "");
    expect(res.state).toBe("error");
    expect(res.errorCode).toBe("REASON_REQUIRED");
  });

  it("blocks unauthorized viewer on reject [atom:contract:rejectPendingAction:unauthorized]", async () => {
    const res = await rejectPendingAction(makePort(), VIEWER_SESSION, VALID_ID, "Not allowed");
    expect(res.state).toBe("error");
    expect(res.errorCode).toBe("OPERATOR_ROLE_REQUIRED");
  });

  it("signs out operator back to viewer_readonly [atom:contract:signOutOperator:happy]", async () => {
    const res = await signOutOperator(makePort());
    expect(res.state).toBe("idle");
    expect(res.data?.mode).toBe("viewer_readonly");
  });

  it("handles invalid sign-out failure gracefully [atom:contract:signOutOperator:invalid]", async () => {
    const res = await signOutOperator(makePort({ signOutOperator: async () => { throw new Error("Bad state"); } }));
    expect(res.state).toBe("error");
    expect(res.errorCode).toBe("SIGN_OUT_FAILED");
  });

  it("handles unauthorized sign-out error cleanly [atom:contract:signOutOperator:unauthorized]", async () => {
    const res = await signOutOperator(makePort({ signOutOperator: async () => { throw new Error("401 unauthorized"); } }));
    expect(res.state).toBe("error");
    expect(res.errorMessage).toContain("401");
  });
});
