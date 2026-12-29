import { useCallback, useEffect, useMemo, useState } from "react";
import { Lock } from "lucide-react";
import {
  queryAuditTimeline,
  type AuditDecisionState,
  type AuditTimelineEntry,
} from "../../core/surfaces/audit-timeline";
import {
  AccordionDisclosure,
  ButtonAction,
  DataTableList,
  DetailDrawerModal,
  DetailDrawerSection,
  FeedbackStatePanel,
  FilterSearchBar,
  HeroHeaderSection,
  StatusBadgePill,
  type RowStatusTone,
  type TableColumn,
} from "../components/ui";
import { formatShortTimestamp, getSetupUrl } from "../data/config";
import { IS_LIVE_BACKEND, opsGatePort } from "../data/demo-port";

interface AuditRow extends AuditTimelineEntry {
  statusTone: RowStatusTone;
}

function formatKeyLabel(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .replace(/\busd\b/gi, "(USD)")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

function decisionLabel(decision: AuditDecisionState): string {
  if (decision === "REQUIRE_APPROVAL") return "Needs Approval";
  if (decision === "ALLOW") return "Allowed";
  if (decision === "DENY") return "Denied";
  if (decision === "APPROVED") return "Approved";
  return "Rejected";
}

function decisionTone(decision: AuditDecisionState) {
  if (decision === "ALLOW" || decision === "APPROVED") return "success" as const;
  if (decision === "REQUIRE_APPROVAL") return "warning" as const;
  return "danger" as const;
}

export function AuditTimelineScreen() {
  const [loadState, setLoadState] = useState<"loading" | "idle" | "empty" | "error" | "offline">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [entries, setEntries] = useState<AuditTimelineEntry[]>([]);
  const [query, setQuery] = useState("");
  const [decisionFilter, setDecisionFilter] = useState<string>("all");
  const [selected, setSelected] = useState<AuditTimelineEntry | null>(null);

  const loadAudit = useCallback(async () => {
    setLoadState("loading");
    setErrorMsg(null);
    const res = await queryAuditTimeline(opsGatePort, { limit: 50 });
    if (res.state === "offline" || res.state === "error") {
      setLoadState(res.state);
      setErrorMsg(res.errorMessage);
      return;
    }
    const next = res.data ?? [];
    setEntries(next);
    setLoadState(next.length === 0 ? "empty" : "idle");
  }, []);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      all: entries.length,
      ALLOW: 0,
      REQUIRE_APPROVAL: 0,
      DENY: 0,
      APPROVED: 0,
      REJECTED: 0,
    };
    for (const e of entries) map[e.decision] = (map[e.decision] ?? 0) + 1;
    return map;
  }, [entries]);

  const rows: AuditRow[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries
      .filter((e) => {
        if (decisionFilter !== "all" && e.decision !== decisionFilter) return false;
        if (!q) return true;
        return (
          e.toolName.toLowerCase().includes(q) ||
          e.requestId.toLowerCase().includes(q) ||
          e.ruleId.toLowerCase().includes(q) ||
          e.eventId.toLowerCase().includes(q)
        );
      })
      .map((e) => ({ ...e, statusTone: decisionTone(e.decision) }));
  }, [entries, query, decisionFilter]);

  useEffect(() => {
    if (selected && !rows.some((r) => r.id === selected.id)) {
      setSelected(null);
    }
  }, [rows, selected]);

  const columns: TableColumn<AuditRow>[] = [
    { key: "createdAt", label: "Time", sortable: true, tabular: true, render: (r) => formatShortTimestamp(r.createdAt) },
    { key: "eventId", label: "Event", render: (r) => <span className="og-mono og-subtle">{r.eventId}</span> },
    { key: "toolName", label: "Tool", sortable: true, render: (r) => <span className="og-strong">{r.toolName}</span> },
    { key: "decision", label: "Decision", render: (r) => <StatusBadgePill label={decisionLabel(r.decision)} tone={decisionTone(r.decision)} dot size="sm" /> },
    { key: "ruleId", label: "Rule", render: (r) => <span className="og-mono og-subtle">{r.ruleId}</span> },
    { key: "actorId", label: "Actor", render: (r) => <span className="og-subtle">{r.actorId === "ACT-01" ? "AI Agent" : r.actorId === "ACT-02" ? "Operator" : r.actorId}</span> },
  ];

  return (
    <div className="og-page">
      <div className="og-sticky-header">
        <HeroHeaderSection
          title="Audit Timeline"
          subtitle="Chronological, append-only record of every evaluated tool call, policy check, and operator decision."
          badgeLabel={IS_LIVE_BACKEND ? "Append-Only Live" : "Append-Only Sample"}
          badgeTone="neutral"
          loading={loadState === "loading"}
          onRefresh={() => void loadAudit()}
          primaryAction={
            <a href={getSetupUrl("S-audit-timeline")} target="_blank" rel="noopener noreferrer" className="og-outline-link">
              Request Custom Setup
            </a>
          }
        />

        <FilterSearchBar
          query={query}
          activeFilter={decisionFilter}
          variant="tabs"
          placeholder="Search tool, request ID, or event..."
          loading={loadState === "loading"}
          filterOptions={[
            { value: "all", label: "All", count: counts.all },
            { value: "ALLOW", label: "Allowed", count: counts.ALLOW },
            { value: "REQUIRE_APPROVAL", label: "Needs Approval", count: counts.REQUIRE_APPROVAL },
            { value: "DENY", label: "Denied", count: counts.DENY },
            { value: "APPROVED", label: "Approved", count: counts.APPROVED },
            { value: "REJECTED", label: "Rejected", count: counts.REJECTED },
          ]}
          onChange={(next) => { setQuery(next.query); setDecisionFilter(next.activeFilter); }}
          onClear={() => { setQuery(""); setDecisionFilter("all"); }}
        />
      </div>

      {loadState === "loading" ? (
        <FeedbackStatePanel state="loading" title="Loading audit entries" description="Reading chronological timeline..." />
      ) : loadState === "error" || loadState === "offline" ? (
        <FeedbackStatePanel state="error" title="Audit timeline unavailable" description={errorMsg ?? "Retry in a moment."} onRetry={() => void loadAudit()} />
      ) : rows.length === 0 ? (
        <FeedbackStatePanel
          state="empty"
          title="No matching audit events"
          description="Try clearing the decision filter or search query."
          primaryAction={<ButtonAction variant="secondary" size="sm" label="Clear filters" onClick={() => { setQuery(""); setDecisionFilter("all"); }} />}
        />
      ) : (
        <DataTableList title="Entries" columns={columns} rows={rows} onRowSelect={(r) => setSelected(r)} />
      )}

      <DetailDrawerModal
        open={Boolean(selected)}
        title={selected ? `Event ${selected.eventId}` : "Audit details"}
        variant="side_drawer"
        onClose={() => setSelected(null)}
        body={
          selected ? (
            <div className="og-section-stack">
              <DetailDrawerSection index={0}>
                <div className="og-actions-row">
                  <StatusBadgePill label={decisionLabel(selected.decision)} tone={decisionTone(selected.decision)} dot />
                  <StatusBadgePill label="Immutable" tone="neutral" icon={<Lock size={12} aria-hidden="true" />} size="sm" />
                </div>
              </DetailDrawerSection>
              <DetailDrawerSection index={1}>
                <AccordionDisclosure
                  defaultOpen={["meta", "summary"]}
                  multiple
                  items={[
                    {
                      id: "meta",
                      title: "Event metadata",
                      subtitle: `Policy v${selected.policyVersion}`,
                      content: (
                        <dl className="og-kv">
                          <dt>Request ID</dt><dd>{selected.requestId}</dd>
                          <dt>Command</dt><dd>{selected.commandId}</dd>
                          <dt>Actor</dt><dd>{selected.actorId === "ACT-01" ? "AI Agent (ACT-01)" : "Operator (ACT-02)"}</dd>
                          <dt>Rule ID</dt><dd>{selected.ruleId}</dd>
                          <dt>Args hash</dt><dd>{selected.argsHash}...</dd>
                          <dt>Recorded</dt><dd>{formatShortTimestamp(selected.createdAt)}</dd>
                        </dl>
                      ),
                    },
                    {
                      id: "summary",
                      title: "Redacted summary snapshot",
                      content: (
                        <dl className="og-kv">
                          {Object.entries(selected.summaryRedacted).map(([k, v]) => (
                            <div key={k} style={{ display: "contents" }}>
                              <dt>{formatKeyLabel(k)}</dt><dd>{String(v)}</dd>
                            </div>
                          ))}
                        </dl>
                      ),
                    },
                  ]}
                />
              </DetailDrawerSection>
            </div>
          ) : null
        }
      />
    </div>
  );
}
