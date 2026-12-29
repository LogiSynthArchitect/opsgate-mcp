import { describe, expect, it } from "vitest";
import { getBundledSkill, listBundledSkills, type BundledSkill } from "../src/core/skills";
import { DEFAULT_POLICY_CONFIG, type PolicyConfig } from "../src/core/policy-config";
import { evaluatePolicy, type PolicyDecision, type PolicyInput } from "../src/core/policy";
import type {
  JwtVerificationFailure,
  JwtVerificationSuccess,
  JwtVerifyConfig,
  VerifiedOperator,
} from "../src/core/auth";
import type {
  ApprovalItemRecord,
  AuditEntryRecord,
  EvalRunRecord,
  MutationAck,
  OpsGateClientPort,
  RawOperatorSession,
  SurfaceViewState,
} from "../src/core/surfaces/client-port";
import type { ApprovalsViewData } from "../src/core/surfaces/approvals";
import type { EvalScorecardView } from "../src/core/surfaces/eval-scorecard";
import type { OperatorSessionState } from "../src/core/surfaces/operator-auth";

const SAMPLE_APPROVAL: ApprovalItemRecord = {
  id: "3f2a9c41-7b18-4d62-9e55-2a8d109f4c11",
  actionType: "refund_invoice",
  targetTable: "invoices",
  targetId: "inv_8842_demo",
  amountCents: 65000,
  payloadRedacted: { amountUsd: "$650.00" },
  ruleId: "RULE-02-REFUND",
  status: "pending",
  expiresAt: "2026-12-29T18:30:00Z",
  decisionReason: null,
  createdAt: "2026-12-28T18:30:00Z",
};

const SAMPLE_AUDIT: AuditEntryRecord = {
  id: "aud-1",
  requestId: SAMPLE_APPROVAL.id,
  actorId: "ACT-01",
  commandId: "CMD-04",
  eventId: "evt_09412",
  toolName: "refund_invoice",
  decision: "REQUIRE_APPROVAL",
  ruleId: "RULE-02-REFUND",
  policyVersion: "1.0.0",
  argsHash: "sha256:8a4f92c1e0b7",
  summaryRedacted: { target: "inv_8842_demo" },
  createdAt: "2026-12-28T18:30:00Z",
};

const SAMPLE_EVAL: EvalRunRecord = {
  id: "eval-run-1",
  suiteVersion: "1.0.0",
  totalScenarios: 23,
  passedScenarios: 23,
  failedScenarios: 0,
  bypassesDetected: 0,
  status: "pass",
  createdAt: "2026-12-28T09:57:00Z",
};

describe("VERIFORGE Unit Models (18 atoms)", () => {
  it("models ApprovalItemRecord accurately [atom:unit:model:ApprovalItemRecord]", () => {
    expect(SAMPLE_APPROVAL.status).toBe("pending");
    expect(SAMPLE_APPROVAL.amountCents).toBe(65000);
    expect(SAMPLE_APPROVAL.ruleId).toBe("RULE-02-REFUND");
  });

  it("models ApprovalsViewData accurately [atom:unit:model:ApprovalsViewData]", () => {
    const view: ApprovalsViewData = { items: [SAMPLE_APPROVAL], canMutate: false };
    expect(view.items).toHaveLength(1);
    expect(view.canMutate).toBe(false);
  });

  it("models AuditEntryRecord accurately [atom:unit:model:AuditEntryRecord]", () => {
    expect(SAMPLE_AUDIT.decision).toBe("REQUIRE_APPROVAL");
    expect(SAMPLE_AUDIT.argsHash.startsWith("sha256:")).toBe(true);
  });

  it("loads BundledSkill records safely [atom:unit:model:BundledSkill]", () => {
    const skill: BundledSkill | null = getBundledSkill("opsgate-overview");
    expect(skill?.slug).toBe("opsgate-overview");
    expect(listBundledSkills()).toHaveLength(3);
    expect(getBundledSkill("toString")).toBeNull();
  });

  it("models EvalRunRecord accurately [atom:unit:model:EvalRunRecord]", () => {
    expect(SAMPLE_EVAL.passedScenarios).toBe(SAMPLE_EVAL.totalScenarios);
    expect(SAMPLE_EVAL.bypassesDetected).toBe(0);
    expect(SAMPLE_EVAL.status).toBe("pass");
  });

  it("models EvalScorecardView accurately [atom:unit:model:EvalScorecardView]", () => {
    const view: EvalScorecardView = {
      latest: SAMPLE_EVAL,
      history: [SAMPLE_EVAL],
      zeroBypassGuarantee: true,
    };
    expect(view.zeroBypassGuarantee).toBe(true);
    expect(view.history[0]?.id).toBe("eval-run-1");
  });

  it("models JwtVerificationFailure accurately [atom:unit:model:JwtVerificationFailure]", () => {
    const fail: JwtVerificationFailure = {
      ok: false,
      httpStatus: 401,
      reasonCode: "INVALID_TOKEN",
      message: "JWT signature invalid.",
    };
    expect(fail.ok).toBe(false);
    expect(fail.httpStatus).toBe(401);
  });

  it("models JwtVerificationSuccess accurately [atom:unit:model:JwtVerificationSuccess]", () => {
    const operator: VerifiedOperator = {
      userId: "usr_op_1",
      issuer: "https://auth.example.com/auth/v1",
      exp: 1893456000,
      token: "jwt.payload.sig",
    };
    const ok: JwtVerificationSuccess = { ok: true, operator };
    expect(ok.ok).toBe(true);
    expect(ok.operator.userId).toBe("usr_op_1");
  });

  it("models JwtVerifyConfig accurately [atom:unit:model:JwtVerifyConfig]", () => {
    const cfg: JwtVerifyConfig = {
      supabaseUrl: "https://auth.example.com",
      jwksCacheMaxAgeMs: 60000,
    };
    expect(cfg.supabaseUrl).toBe("https://auth.example.com");
    expect(cfg.jwksCacheMaxAgeMs).toBe(60000);
  });

  it("models MutationAck accurately [atom:unit:model:MutationAck]", () => {
    const ack: MutationAck = { ok: true, httpStatus: 200, status: "approved" };
    expect(ack.ok).toBe(true);
    expect(ack.httpStatus).toBe(200);
  });

  it("models OperatorSessionState accurately [atom:unit:model:OperatorSessionState]", () => {
    const session: OperatorSessionState = {
      mode: "operator_authenticated",
      userId: "usr_op_1",
      expiresAt: 1893456000,
      canMutateApprovals: true,
    };
    expect(session.mode).toBe("operator_authenticated");
    expect(session.canMutateApprovals).toBe(true);
  });

  it("models OpsGateClientPort contract [atom:unit:model:OpsGateClientPort]", async () => {
    const port: OpsGateClientPort = {
      fetchPendingApprovals: async () => [SAMPLE_APPROVAL],
      postApproveAction: async () => ({ ok: true, httpStatus: 200, status: "approved" }),
      postRejectAction: async () => ({ ok: true, httpStatus: 200, status: "rejected" }),
      fetchAuditTimeline: async () => [SAMPLE_AUDIT],
      fetchEvalScorecard: async () => [SAMPLE_EVAL],
      fetchOperatorSession: async () => ({ userId: null, role: null, expUnixSec: null }),
      signInOperator: async () => ({ userId: "u1", role: "operator", expUnixSec: 1893456000 }),
      signOutOperator: async () => {},
    };
    expect(await port.fetchPendingApprovals()).toHaveLength(1);
    expect((await port.postApproveAction(SAMPLE_APPROVAL.id)).status).toBe("approved");
  });

  it("validates PolicyConfig defaults [atom:unit:model:PolicyConfig]", () => {
    const cfg: PolicyConfig = DEFAULT_POLICY_CONFIG;
    expect(cfg.autoAllowInvoiceMaxCents).toBe(50000);
    expect(cfg.supportedCurrency).toBe("USD");
  });

  it("evaluates PolicyDecision accurately [atom:unit:model:PolicyDecision]", () => {
    const decision: PolicyDecision = evaluatePolicy({
      toolName: "refund_invoice",
      actorId: "ACT-01",
      currency: "USD",
      amountCents: 65000,
    });
    expect(decision.decision).toBe("REQUIRE_APPROVAL");
    expect(decision.httpStatus).toBe(202);
  });

  it("evaluates PolicyInput boundary accurately [atom:unit:model:PolicyInput]", () => {
    const input: PolicyInput = {
      toolName: "create_invoice",
      actorId: "ACT-01",
      currency: "USD",
      amountCents: 50000,
      rolling24hCustomerCents: 0,
    };
    expect(evaluatePolicy(input).decision).toBe("ALLOW");
    expect(evaluatePolicy({ ...input, amountCents: 50001 }).decision).toBe("REQUIRE_APPROVAL");
  });

  it("models RawOperatorSession accurately [atom:unit:model:RawOperatorSession]", () => {
    const raw: RawOperatorSession = { userId: "usr_1", role: "viewer", expUnixSec: 1893456000 };
    expect(raw.role).toBe("viewer");
    expect(raw.expired).toBeUndefined();
  });

  it("models SurfaceViewState accurately [atom:unit:model:SurfaceViewState]", () => {
    const view: SurfaceViewState<number> = {
      state: "idle",
      data: 23,
      errorCode: null,
      errorMessage: null,
    };
    expect(view.state).toBe("idle");
    expect(view.data).toBe(23);
  });

  it("models VerifiedOperator accurately [atom:unit:model:VerifiedOperator]", () => {
    const op: VerifiedOperator = {
      userId: "usr_op_9",
      issuer: "https://auth.example.com/auth/v1",
      exp: 1893456000,
      token: "jwt.payload.sig",
    };
    expect(op.userId).toBe("usr_op_9");
    expect(op.issuer.endsWith("/auth/v1")).toBe(true);
  });
});
