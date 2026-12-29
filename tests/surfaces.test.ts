import { describe, expect, it } from "vitest";
import {
  approvePendingAction,
  getEvalScorecard,
  listPendingApprovals,
  makeLoadingState,
  makeMutatingState,
  queryAuditTimeline,
  rejectPendingAction,
  type AuditTimelineEntry,
  type EvalScorecardSummary,
  type OperatorSessionState,
  type PendingApprovalItem,
} from "../src/core/surfaces/index";
import { createMockClientPort } from "./helpers/mock-client-port";

const OP_SESSION: OperatorSessionState = {
  mode: "operator_authenticated",
  userId: "11111111-1111-4111-8111-111111111101",
  expiresAt: 9_999_999_999,
  canMutateApprovals: true,
};

const VIEWER_SESSION: OperatorSessionState = {
  mode: "viewer_readonly",
  userId: null,
  expiresAt: null,
  canMutateApprovals: false,
};

const SAMPLE_APPROVALS: PendingApprovalItem[] = [
  {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
    actionType: "create_invoice",
    targetTable: "ops_invoices",
    targetId: "33333333-3333-4333-8333-333333333301",
    amountCents: 75000,
    payloadRedacted: { description: "Quarterly retainer" },
    ruleId: "RULE-02-SINGLE-CAP",
    status: "pending",
    expiresAt: "2026-12-25T00:00:00Z",
    decisionReason: null,
    createdAt: "2026-12-24T01:00:00+00:00",
  },
  {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
    actionType: "refund_invoice",
    targetTable: "ops_invoices",
    targetId: "33333333-3333-4333-8333-333333333302",
    amountCents: 20000,
    payloadRedacted: { reason: "Duplicate invoice" },
    ruleId: "RULE-02-REFUND",
    status: "rejected",
    expiresAt: "2026-12-25T00:00:00Z",
    decisionReason: "Duplicate ticket",
    createdAt: "2026-12-24T02:00:00Z",
  },
];

const SAMPLE_AUDIT: AuditTimelineEntry[] = [
  {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
    requestId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
    actorId: "ACT-01",
    commandId: "CMD-03",
    eventId: "EVT-03",
    toolName: "create_invoice",
    decision: "REQUIRE_APPROVAL",
    ruleId: "RULE-02-SINGLE-CAP",
    policyVersion: "1.0.0",
    argsHash: "v1:abc...",
    summaryRedacted: { amount_cents: 75000 },
    createdAt: "2026-12-24T01:00:00Z",
  },
  {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
    requestId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2",
    actorId: "ACT-01",
    commandId: "CMD-01",
    eventId: "EVT-01",
    toolName: "list_customers",
    decision: "ALLOW",
    ruleId: "RULE-01-READ",
    policyVersion: "1.0.0",
    argsHash: "v1:def...",
    summaryRedacted: { limit: 25 },
    createdAt: "2026-12-24T02:00:00Z",
  },
];

describe("Layer-5 Headless Client Facade (SCR-01..SCR-04, 6-State Machine)", () => {
  it("supports loading and mutating states and semantic error codes", async () => {
    expect(makeLoadingState().state).toBe("loading");
    expect(makeMutatingState(SAMPLE_APPROVALS).state).toBe("mutating");

    const port = createMockClientPort({ approvals: SAMPLE_APPROVALS });
    expect((await approvePendingAction(port, VIEWER_SESSION, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1")).errorCode).toBe("OPERATOR_ROLE_REQUIRED");
    expect((await approvePendingAction(port, OP_SESSION, "bad-id")).errorCode).toBe("INVALID_ID");
    expect((await rejectPendingAction(port, OP_SESSION, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1", "   ")).errorCode).toBe("REASON_REQUIRED");
    expect((await approvePendingAction(createMockClientPort({ approveAck: { ok: false, httpStatus: 409, status: "already_resolved" } }), OP_SESSION, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1")).errorCode).toBe("CONFLICT");
    expect((await rejectPendingAction(createMockClientPort({ rejectAck: { ok: false, httpStatus: 410, status: "expired" } }), OP_SESSION, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1", "late")).errorCode).toBe("EXPIRED");
  });

  it("sorts timestamps correctly via Date.parse and handles empty/offline states", async () => {
    const port = createMockClientPort({ approvals: SAMPLE_APPROVALS, audits: SAMPLE_AUDIT });
    const approvals = await listPendingApprovals(port, OP_SESSION);
    expect(approvals.state).toBe("idle");
    expect(approvals.data?.items[0]?.id).toBe("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2");

    expect((await listPendingApprovals(createMockClientPort({ offline: true }), VIEWER_SESSION)).state).toBe("offline");
    expect((await queryAuditTimeline(port, { decision: "ALLOW" })).data).toHaveLength(1);
    expect((await queryAuditTimeline(port, { limit: 99 })).errorCode).toBe("INVALID_FILTERS");

    const runs: EvalScorecardSummary[] = [
      { id: "r1", suiteVersion: "1.0.0", totalScenarios: 18, passedScenarios: 18, failedScenarios: 0, bypassesDetected: 0, status: "pass", createdAt: "2026-12-24T03:00:00Z" },
    ];
    expect((await getEvalScorecard(createMockClientPort({ evals: runs }))).data?.zeroBypassGuarantee).toBe(true);
    expect((await getEvalScorecard(createMockClientPort({ evals: [] }))).state).toBe("empty");
  });
});
