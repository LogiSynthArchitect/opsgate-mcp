import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Lock, X } from "lucide-react";
import {
  approvePendingAction,
  listPendingApprovals,
  rejectPendingAction,
  type ApprovalStatus,
  type PendingApprovalItem,
} from "../../core/surfaces/approvals";
import type { OperatorSessionState } from "../../core/surfaces/operator-auth";
import {
  ButtonAction, ConfirmActionOverlay, DataTableList, DetailDrawerModal,
  DetailDrawerSection, FeedbackStatePanel, FilterSearchBar, HeroHeaderSection,
  InlineBannerNotice, StatusBadgePill, showToast, type RowStatusTone, type TableColumn,
} from "../components/ui";
import { LocalSandboxCard } from "../components/approvals/LocalSandboxCard";
import { formatShortTimestamp, formatUsdCents, getSetupUrl } from "../data/config";
import { opsGatePort } from "../data/demo-port";

interface ApprovalRow extends PendingApprovalItem { statusTone: RowStatusTone; }
const statusToTone = (s: ApprovalStatus): RowStatusTone =>
  s === "approved" ? "success" : s === "pending" ? "warning" : s === "expired" ? "muted" : "danger";
const pillTone = (s: ApprovalStatus) =>
  s === "approved" ? ("success" as const) : s === "pending" ? ("warning" as const) : s === "expired" ? ("neutral" as const) : ("danger" as const);

export function ApprovalsScreen({ session, onOpenAuth }: { session: OperatorSessionState; onOpenAuth: () => void }) {
  const [loadState, setLoadState] = useState<"loading" | "idle" | "empty" | "error" | "offline">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [items, setItems] = useState<PendingApprovalItem[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<PendingApprovalItem | null>(null);
  const [confirmMode, setConfirmMode] = useState<"approve" | "reject" | null>(null);
  const [mutating, setMutating] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoadState("loading");
    setErrorMsg(null);
    const res = await listPendingApprovals(opsGatePort, session);
    if (res.state === "offline" || res.state === "error") {
      setLoadState(res.state);
      setErrorMsg(res.errorMessage);
      return;
    }
    const next = res.data?.items ?? [];
    setItems(next);
    setLoadState(next.length === 0 ? "empty" : "idle");
  }, [session]);

  useEffect(() => { void loadQueue(); }, [loadQueue]);

  const counts = useMemo(() => {
    const map = { all: items.length, pending: 0, approved: 0, rejected: 0, expired: 0 };
    for (const item of items) map[item.status] += 1;
    return map;
  }, [items]);

  const rows: ApprovalRow[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((item) => {
        if (statusFilter !== "all" && item.status !== statusFilter) return false;
        if (!q) return true;
        return (
          item.actionType.toLowerCase().includes(q) ||
          (item.targetId ?? "").toLowerCase().includes(q) ||
          item.ruleId.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q)
        );
      })
      .map((item) => ({ ...item, statusTone: statusToTone(item.status) }));
  }, [items, query, statusFilter]);

  async function handleConfirm(reason?: string) {
    if (!selected || !confirmMode) return;
    setMutating(true);
    setMutationError(null);
    const res =
      confirmMode === "approve"
        ? await approvePendingAction(opsGatePort, session, selected.id, reason)
        : await rejectPendingAction(opsGatePort, session, selected.id, reason ?? "");
    setMutating(false);
    if (res.state === "error" || res.state === "offline") {
      setMutationError(res.errorMessage ?? "Action could not be completed.");
      if (res.errorCode === "CONFLICT" || res.errorCode === "EXPIRED") await loadQueue();
      return;
    }
    showToast({
      tone: confirmMode === "approve" ? "success" : "warning",
      title: confirmMode === "approve" ? "Request approved" : "Request rejected",
      description: `${selected.targetId ?? selected.actionType} updated in the audit log.`,
    });
    setConfirmMode(null);
    setSelected(null);
    await loadQueue();
  }

  const columns: TableColumn<ApprovalRow>[] = [
    { key: "actionType", label: "Action", sortable: true, render: (r) => <span className="og-mono">{r.actionType}</span> },
    { key: "targetId", label: "Target", render: (r) => <span className="og-mono">{r.targetId ?? r.targetTable}</span> },
    { key: "amountCents", label: "Amount", align: "right", sortable: true, tabular: true, render: (r) => <span className="og-amt-cell">{formatUsdCents(r.amountCents)}</span> },
    { key: "ruleId", label: "Rule", render: (r) => <span className="og-mono">{r.ruleId}</span> },
    { key: "status", label: "Status", render: (r) => <StatusBadgePill label={r.status} tone={pillTone(r.status)} dot size="sm" /> },
  ];

  return (
    <div className="og-page">
      <HeroHeaderSection
        title="Approvals"
        subtitle="Review paused high-risk requests or preview fail-closed rules locally."
        loading={loadState === "loading"}
        onRefresh={() => void loadQueue()}
        primaryAction={
          session.canMutateApprovals ? (
            <a href={getSetupUrl("S-approvals")} target="_blank" rel="noopener noreferrer" className="og-link-btn">
              Request Custom Setup
            </a>
          ) : (
            <ButtonAction variant="primary" size="sm" label="Operator Sign In" onClick={onOpenAuth} />
          )
        }
      />

      <InlineBannerNotice
        visible={!session.canMutateApprovals && session.mode === "session_expired"}
        tone="warning"
        title="Operator session expired"
        message="Sign back in to unlock real Approve and Reject actions."
        actionLabel="Operator Sign In"
        onAction={onOpenAuth}
      />

      <section className="og-queue-stack" aria-label="Real approvals queue">

        <FilterSearchBar
          query={query}
          activeFilter={statusFilter}
          variant="tabs"
          placeholder="Search action, target ID, or rule..."
          loading={loadState === "loading"}
          filterOptions={[
            { value: "all", label: "All", count: counts.all },
            { value: "pending", label: "Pending", count: counts.pending },
            { value: "approved", label: "Approved", count: counts.approved },
            { value: "rejected", label: "Rejected", count: counts.rejected },
            { value: "expired", label: "Expired", count: counts.expired },
          ]}
          onChange={(next) => { setQuery(next.query); setStatusFilter(next.activeFilter); }}
          onClear={() => { setQuery(""); setStatusFilter("all"); }}
        />

        {loadState === "loading" ? (
          <FeedbackStatePanel state="loading" title="Loading approvals queue" description="Checking current requests..." />
        ) : loadState === "error" || loadState === "offline" ? (
          <FeedbackStatePanel state="error" title={loadState === "offline" ? "Connection offline" : "Unable to load approvals"} description={errorMsg ?? "Try refreshing the queue."} onRetry={() => void loadQueue()} />
        ) : rows.length === 0 ? (
          <FeedbackStatePanel state="empty" title="No matching requests" description="No approval requests match the current filter." primaryAction={<ButtonAction variant="secondary" size="sm" label="Clear filters" onClick={() => { setQuery(""); setStatusFilter("all"); }} />} />
        ) : (
          <DataTableList title="Approval requests" columns={columns} rows={rows} onRowSelect={(r) => setSelected(r)} />
        )}
      </section>

      <LocalSandboxCard />

      <DetailDrawerModal
        open={Boolean(selected)}
        title={selected ? `${selected.actionType} (${selected.targetId ?? selected.targetTable})` : "Request details"}
        variant="side_drawer"
        onClose={() => { setSelected(null); setMutationError(null); }}
        body={selected ? (
          <div className="og-section-stack">
            <DetailDrawerSection index={0}>
              <div className="og-drawer-hero">
                <div>
                  <span className="og-drawer-eyebrow">Amount</span>
                  <div className="og-drawer-amount">{formatUsdCents(selected.amountCents)}</div>
                </div>
                <StatusBadgePill label={selected.status} tone={pillTone(selected.status)} dot />
              </div>
            </DetailDrawerSection>
            <DetailDrawerSection index={1}>
              <dl className="og-kv og-drawer-well">
                <dt>Request ID</dt><dd>{selected.id}</dd>
                <dt>Rule</dt><dd>{selected.ruleId}</dd>
                <dt>Created</dt><dd>{formatShortTimestamp(selected.createdAt)}</dd>
                <dt>Expires</dt><dd>{formatShortTimestamp(selected.expiresAt)}</dd>
                {selected.decisionReason ? (<><dt>Decision note</dt><dd>{selected.decisionReason}</dd></>) : null}
              </dl>
            </DetailDrawerSection>
            <DetailDrawerSection index={2}>
              <div className="og-drawer-well">
                <p className="og-drawer-well-title">Redacted payload snapshot</p>
                <dl className="og-kv">
                  {Object.entries(selected.payloadRedacted).map(([k, v]) => (
                    <div key={k} style={{ display: "contents" }}>
                      <dt>{k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase())}</dt>
                      <dd>{String(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </DetailDrawerSection>
          </div>
        ) : null}
        footer={selected && selected.status === "pending" ? (
          <div className="og-actions-row">
            {session.canMutateApprovals ? (
              <>
                <ButtonAction variant="primary" size="md" label="Approve" leadingIcon={<Check size={15} aria-hidden="true" />} onClick={() => setConfirmMode("approve")} />
                <ButtonAction variant="destructive" size="md" label="Reject" leadingIcon={<X size={15} aria-hidden="true" />} onClick={() => setConfirmMode("reject")} />
              </>
            ) : (
              <ButtonAction variant="secondary" size="md" label="Sign in as operator to decide" leadingIcon={<Lock size={14} aria-hidden="true" />} onClick={() => { setSelected(null); onOpenAuth(); }} />
            )}
          </div>
        ) : null}
      />

      <ConfirmActionOverlay
        open={Boolean(selected && confirmMode)}
        title={confirmMode === "approve" ? "Approve pending request?" : "Reject pending request?"}
        consequence={confirmMode === "approve" ? "This records an operator approval and allows execution." : "This permanently blocks the request and logs your reason."}
        confirmLabel={confirmMode === "approve" ? "Confirm Approve" : "Confirm Reject"}
        variant={confirmMode === "approve" ? "gated_approval" : "destructive"}
        loading={mutating}
        error={mutationError ?? undefined}
        inputPrompt={confirmMode === "reject" ? "Short rejection reason (required):" : "Optional approval note:"}
        onCancel={() => { setConfirmMode(null); setMutationError(null); }}
        onConfirm={(note) => void handleConfirm(note)}
      />
    </div>
  );
}
