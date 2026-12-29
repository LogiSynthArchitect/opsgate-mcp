import { createHttpOpsGateAdapter } from "../../client/http-adapter";
import type {
  ApprovalItemRecord,
  AuditEntryRecord,
  MutationAck,
  OpsGateClientPort,
  RawOperatorSession,
} from "../../core/surfaces/client-port";
import {
  buildEvalHistory,
  INITIAL_APPROVALS,
  INITIAL_AUDIT,
  LATEST_EVAL_SNAPSHOT,
} from "./demo-fixtures";

export { LATEST_EVAL_SNAPSHOT };

function readDemoState(): "loading" | "empty" | "error" | null {
  if (typeof window === "undefined") return null;
  const val = new URLSearchParams(window.location.search).get("demoState");
  return val === "loading" || val === "empty" || val === "error" ? val : null;
}

function createLocalDemoPort(): OpsGateClientPort {
  const approvals: ApprovalItemRecord[] = INITIAL_APPROVALS.map((a) => ({ ...a }));
  const audit: AuditEntryRecord[] = INITIAL_AUDIT.map((e) => ({ ...e }));
  let session: RawOperatorSession = { userId: null, role: null, expUnixSec: null };

  return {
    async fetchPendingApprovals(statusFilter) {
      const mode = readDemoState();
      if (mode === "loading") return new Promise<ApprovalItemRecord[]>(() => {});
      if (mode === "error") throw new Error("Unable to reach the local preview approvals store. Retry in a moment.");
      if (mode === "empty") return [];
      await new Promise((r) => setTimeout(r, 140));
      return statusFilter
        ? approvals.filter((a) => a.status === statusFilter)
        : approvals.map((a) => ({ ...a }));
    },
    async postApproveAction(requestId, decisionReason): Promise<MutationAck> {
      await new Promise((r) => setTimeout(r, 200));
      const idx = approvals.findIndex((a) => a.id === requestId);
      if (idx === -1) return { ok: false, httpStatus: 409, status: "conflict" };
      const item = approvals[idx]!;
      if (item.status === "expired") return { ok: false, httpStatus: 410, status: "expired" };
      if (item.status !== "pending") return { ok: false, httpStatus: 409, status: "conflict" };
      approvals[idx] = {
        ...item,
        status: "approved",
        decisionReason: decisionReason ?? "Approved via operator dashboard.",
      };
      audit.unshift({
        id: `aud-${Date.now()}`,
        requestId: item.id,
        actorId: "ACT-02",
        commandId: "CMD-05",
        eventId: `evt_${Math.floor(10000 + Math.random() * 89999)}`,
        toolName: "approve_action",
        decision: "APPROVED",
        ruleId: "RULE-OPERATOR-SIGN",
        policyVersion: "1.0.0",
        argsHash: `sha256:${item.id.slice(0, 12)}`,
        summaryRedacted: {
          target: item.targetId ?? item.targetTable,
          reason: decisionReason ?? "Approved via operator dashboard.",
        },
        createdAt: new Date().toISOString(),
      });
      return { ok: true, httpStatus: 200, status: "approved" };
    },
    async postRejectAction(requestId, decisionReason): Promise<MutationAck> {
      await new Promise((r) => setTimeout(r, 200));
      const idx = approvals.findIndex((a) => a.id === requestId);
      if (idx === -1) return { ok: false, httpStatus: 409, status: "conflict" };
      const item = approvals[idx]!;
      if (item.status === "expired") return { ok: false, httpStatus: 410, status: "expired" };
      if (item.status !== "pending") return { ok: false, httpStatus: 409, status: "conflict" };
      approvals[idx] = { ...item, status: "rejected", decisionReason };
      audit.unshift({
        id: `aud-${Date.now()}`,
        requestId: item.id,
        actorId: "ACT-02",
        commandId: "CMD-05",
        eventId: `evt_${Math.floor(10000 + Math.random() * 89999)}`,
        toolName: "reject_action",
        decision: "REJECTED",
        ruleId: "RULE-OPERATOR-SIGN",
        policyVersion: "1.0.0",
        argsHash: `sha256:${item.id.slice(0, 12)}`,
        summaryRedacted: {
          target: item.targetId ?? item.targetTable,
          reason: decisionReason,
        },
        createdAt: new Date().toISOString(),
      });
      return { ok: true, httpStatus: 200, status: "rejected" };
    },
    async fetchAuditTimeline(filters) {
      const mode = readDemoState();
      if (mode === "loading") return new Promise<AuditEntryRecord[]>(() => {});
      if (mode === "error") throw new Error("Audit timeline preview failed to load. Retry in a moment.");
      if (mode === "empty") return [];
      await new Promise((r) => setTimeout(r, 120));
      return audit
        .filter((e) => {
          if (filters.decision && e.decision !== filters.decision) return false;
          if (filters.toolName && !e.toolName.toLowerCase().includes(filters.toolName.toLowerCase())) return false;
          if (filters.requestId && !e.requestId.toLowerCase().includes(filters.requestId.toLowerCase())) return false;
          return true;
        })
        .slice(0, filters.limit);
    },
    async fetchEvalScorecard() {
      const mode = readDemoState();
      if (mode === "loading") return new Promise<ReturnType<typeof buildEvalHistory>>(() => {});
      if (mode === "error") throw new Error("Persisted eval scorecard is unavailable right now. Retry in a moment.");
      if (mode === "empty") return [];
      await new Promise((r) => setTimeout(r, 100));
      return buildEvalHistory();
    },
    async fetchOperatorSession() {
      return { ...session };
    },
    async signInOperator(email, password) {
      const mode = readDemoState();
      if (mode === "loading") return new Promise<RawOperatorSession>(() => {});
      await new Promise((r) => setTimeout(r, 220));
      if (email.includes("expired")) {
        session = { userId: null, role: null, expUnixSec: Math.floor(Date.now() / 1000) - 600, expired: true };
        return { ...session };
      }
      if (password === "wrongpass" || password.length < 8) {
        throw new Error("Invalid operator credentials. Real mutations require a verified operator JWT.");
      }
      if (email.includes("viewer")) {
        session = {
          userId: "usr_viewer_readonly",
          role: "viewer",
          expUnixSec: Math.floor(Date.now() / 1000) + 3600,
        };
        return { ...session };
      }
      session = { userId: null, role: null, expUnixSec: null };
      throw new Error(
        "Live Supabase Auth is not connected in local preview mode. Configure VITE_OPSGATE_API_URL and Supabase Auth env vars to sign in as a real operator.",
      );
    },
    async signOutOperator() {
      session = { userId: null, role: null, expUnixSec: null };
    },
  };
}

const workerUrl = import.meta.env.VITE_OPSGATE_API_URL as string | undefined;
const supabaseAuthUrl = import.meta.env.VITE_SUPABASE_AUTH_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const IS_LIVE_BACKEND = Boolean(workerUrl && supabaseAuthUrl && supabaseAnonKey);

export const opsGatePort: OpsGateClientPort = IS_LIVE_BACKEND
  ? createHttpOpsGateAdapter({
      workerBaseUrl: workerUrl!,
      supabaseAuthUrl: supabaseAuthUrl!,
      supabaseAnonKey: supabaseAnonKey!,
    })
  : createLocalDemoPort();
