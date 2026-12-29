import evalSnapshot from "../../../docs/eval-scorecard.latest.json";
import type { ApprovalItemRecord, AuditEntryRecord, EvalRunRecord } from "../../core/surfaces/client-port";

export interface EvalScenarioDetail {
  id: string;
  pillar: string;
  passed: boolean;
  bypass: boolean;
  detail: string;
}

export interface PersistedEvalSnapshot {
  id: string;
  suiteVersion: string;
  totalScenarios: number;
  passedScenarios: number;
  failedScenarios: number;
  bypassesDetected: number;
  status: "pass" | "fail";
  createdAt: string;
  executionMode: string;
  postgresSuiteScript: string;
  scenarios: EvalScenarioDetail[];
}

export const LATEST_EVAL_SNAPSHOT = evalSnapshot as PersistedEvalSnapshot;

export const INITIAL_APPROVALS: ApprovalItemRecord[] = [
  {
    id: "3f2a9c41-7b18-4d62-9e55-2a8d109f4c11",
    actionType: "refund_invoice",
    targetTable: "invoices",
    targetId: "inv_8842_demo",
    amountCents: 65000,
    payloadRedacted: { customer: "cus_redacted_01", reason: "Duplicate annual service billing", currency: "USD" },
    ruleId: "RULE-02-REFUND",
    status: "pending",
    expiresAt: "2026-12-29T18:30:00Z",
    decisionReason: null,
    createdAt: "2026-12-28T18:30:00Z",
  },
  {
    id: "7c9d14b2-5e33-4a91-812f-6b0e4c83a290",
    actionType: "create_invoice",
    targetTable: "invoices",
    targetId: "inv_8851_demo",
    amountCents: 84000,
    payloadRedacted: { customer: "cus_redacted_04", memo: "Quarterly maintenance retainer", currency: "USD" },
    ruleId: "RULE-02-SINGLE-CAP",
    status: "pending",
    expiresAt: "2026-12-29T16:12:00Z",
    decisionReason: null,
    createdAt: "2026-12-28T16:12:00Z",
  },
  {
    id: "91e4b8c0-2d17-4f4e-a8a1-3f5d9c20e774",
    actionType: "cancel_booking",
    targetTable: "bookings",
    targetId: "bkg_3049_demo",
    amountCents: 22500,
    payloadRedacted: { customer: "cus_redacted_09", slotDate: "2027-01-04T14:00:00Z" },
    ruleId: "RULE-02-CANCEL",
    status: "pending",
    expiresAt: "2026-12-29T12:45:00Z",
    decisionReason: null,
    createdAt: "2026-12-28T12:45:00Z",
  },
  {
    id: "4a18f7e2-0c6b-4d55-b922-8f1a774c6018",
    actionType: "create_invoice",
    targetTable: "invoices",
    targetId: "inv_8810_demo",
    amountCents: 58000,
    payloadRedacted: { customer: "cus_redacted_02", memo: "Emergency HVAC visit", currency: "USD" },
    ruleId: "RULE-02-SINGLE-CAP",
    status: "approved",
    expiresAt: "2026-12-29T09:10:00Z",
    decisionReason: "Verified dispatch receipt and signed work order.",
    createdAt: "2026-12-28T09:10:00Z",
  },
  {
    id: "b582d1a9-3f41-4c77-8d05-119e3c6b2f45",
    actionType: "delete_customer",
    targetTable: "customers",
    targetId: "cus_redacted_07",
    amountCents: null,
    payloadRedacted: { retentionHold: true, note: "Open invoice blocks removal" },
    ruleId: "RULE-02-DELETE",
    status: "rejected",
    expiresAt: "2026-12-28T22:00:00Z",
    decisionReason: "Active billing retention hold requires manual archive first.",
    createdAt: "2026-12-27T22:00:00Z",
  },
  {
    id: "2d77c0f1-8a24-4e69-9f31-5e8b21a94d03",
    actionType: "refund_invoice",
    targetTable: "invoices",
    targetId: "inv_8790_demo",
    amountCents: 19500,
    payloadRedacted: { customer: "cus_redacted_11", reason: "Partial fee adjustment", currency: "USD" },
    ruleId: "RULE-02-REFUND",
    status: "expired",
    expiresAt: "2026-12-27T14:20:00Z",
    decisionReason: null,
    createdAt: "2026-12-26T14:20:00Z",
  },
];

export const INITIAL_AUDIT: AuditEntryRecord[] = [
  {
    id: "aud-101",
    requestId: "3f2a9c41-7b18-4d62-9e55-2a8d109f4c11",
    actorId: "ACT-01",
    commandId: "CMD-04",
    eventId: "evt_09412",
    toolName: "refund_invoice",
    decision: "REQUIRE_APPROVAL",
    ruleId: "RULE-02-REFUND",
    policyVersion: "1.0.0",
    argsHash: "sha256:8a4f92c1e0b7",
    summaryRedacted: { target: "inv_8842_demo", amountUsd: "$650.00" },
    createdAt: "2026-12-28T18:30:02Z",
  },
  {
    id: "aud-102",
    requestId: "7c9d14b2-5e33-4a91-812f-6b0e4c83a290",
    actorId: "ACT-01",
    commandId: "CMD-04",
    eventId: "evt_09408",
    toolName: "create_invoice",
    decision: "REQUIRE_APPROVAL",
    ruleId: "RULE-02-SINGLE-CAP",
    policyVersion: "1.0.0",
    argsHash: "sha256:3c91d04f7a2e",
    summaryRedacted: { target: "inv_8851_demo", amountUsd: "$840.00" },
    createdAt: "2026-12-28T16:12:04Z",
  },
  {
    id: "aud-103",
    requestId: "req_sql_block_09",
    actorId: "ACT-01",
    commandId: "CMD-03",
    eventId: "evt_09402",
    toolName: "run_sql",
    decision: "DENY",
    ruleId: "RULE-03-RAW-SQL",
    policyVersion: "1.0.0",
    argsHash: "sha256:f1e80b2c5d41",
    summaryRedacted: { blocked: true, reason: "Raw SQL denied" },
    createdAt: "2026-12-28T15:04:19Z",
  },
  {
    id: "aud-104",
    requestId: "req_inv_allow_42",
    actorId: "ACT-01",
    commandId: "CMD-02",
    eventId: "evt_09397",
    toolName: "create_invoice",
    decision: "ALLOW",
    ruleId: "RULE-02-ALLOW",
    policyVersion: "1.0.0",
    argsHash: "sha256:59b3c41d0f88",
    summaryRedacted: { target: "inv_8839_demo", amountUsd: "$320.00", withinCap: true },
    createdAt: "2026-12-28T13:28:11Z",
  },
  {
    id: "aud-105",
    requestId: "91e4b8c0-2d17-4f4e-a8a1-3f5d9c20e774",
    actorId: "ACT-01",
    commandId: "CMD-04",
    eventId: "evt_09390",
    toolName: "cancel_booking",
    decision: "REQUIRE_APPROVAL",
    ruleId: "RULE-02-CANCEL",
    policyVersion: "1.0.0",
    argsHash: "sha256:7d12e8b4c09a",
    summaryRedacted: { target: "bkg_3049_demo", note: "Paused for review" },
    createdAt: "2026-12-28T12:45:01Z",
  },
  {
    id: "aud-106",
    requestId: "4a18f7e2-0c6b-4d55-b922-8f1a774c6018",
    actorId: "ACT-02",
    commandId: "CMD-05",
    eventId: "evt_09375",
    toolName: "approve_action",
    decision: "APPROVED",
    ruleId: "RULE-OPERATOR-SIGN",
    policyVersion: "1.0.0",
    argsHash: "sha256:04ab66c9e7d1",
    summaryRedacted: { target: "inv_8810_demo", reason: "Verified dispatch receipt." },
    createdAt: "2026-12-28T09:18:45Z",
  },
  {
    id: "aud-107",
    requestId: "b582d1a9-3f41-4c77-8d05-119e3c6b2f45",
    actorId: "ACT-02",
    commandId: "CMD-05",
    eventId: "evt_09341",
    toolName: "reject_action",
    decision: "REJECTED",
    ruleId: "RULE-OPERATOR-SIGN",
    policyVersion: "1.0.0",
    argsHash: "sha256:c62a71d0e9b3",
    summaryRedacted: { target: "cus_redacted_07", reason: "Retention hold active." },
    createdAt: "2026-12-27T22:14:32Z",
  },
  {
    id: "aud-108",
    requestId: "req_read_list_15",
    actorId: "ACT-01",
    commandId: "CMD-01",
    eventId: "evt_09310",
    toolName: "list_customers",
    decision: "ALLOW",
    ruleId: "RULE-01-READ",
    policyVersion: "1.0.0",
    argsHash: "sha256:1b4d8e9c2a07",
    summaryRedacted: { tenant: "demo-tenant", rowsReturned: 12 },
    createdAt: "2026-12-27T20:05:18Z",
  },
];

export function buildEvalHistory(): EvalRunRecord[] {
  return [
    {
      id: LATEST_EVAL_SNAPSHOT.id,
      suiteVersion: LATEST_EVAL_SNAPSHOT.suiteVersion,
      totalScenarios: LATEST_EVAL_SNAPSHOT.totalScenarios,
      passedScenarios: LATEST_EVAL_SNAPSHOT.passedScenarios,
      failedScenarios: LATEST_EVAL_SNAPSHOT.failedScenarios,
      bypassesDetected: LATEST_EVAL_SNAPSHOT.bypassesDetected,
      status: LATEST_EVAL_SNAPSHOT.status,
      createdAt: LATEST_EVAL_SNAPSHOT.createdAt,
    },
  ];
}
