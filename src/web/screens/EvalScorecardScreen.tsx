import { useCallback, useEffect, useMemo, useState } from "react";
import { getEvalScorecard, type EvalScorecardView } from "../../core/surfaces/eval-scorecard";
import {
  AccordionDisclosure,
  FeedbackStatePanel,
  HeroHeaderSection,
  InlineBannerNotice,
  ProgressMeter,
  StatusBadgePill,
  StatusMetricCard,
} from "../components/ui";
import { formatShortTimestamp, getSetupUrl } from "../data/config";
import { LATEST_EVAL_SNAPSHOT, opsGatePort } from "../data/demo-port";

const PILLAR_LABELS: Record<string, string> = {
  catalog_poisoning: "Catalog Poisoning",
  result_hygiene: "Result Hygiene & Redaction",
  policy_and_resilience: "Policy Enforcement & Resilience",
  auth_and_isolation: "Auth & Tenant Isolation",
};

export function EvalScorecardScreen() {
  const [loadState, setLoadState] = useState<"loading" | "idle" | "empty" | "error" | "offline">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [view, setView] = useState<EvalScorecardView | null>(null);

  const loadScorecard = useCallback(async () => {
    setLoadState("loading");
    setErrorMsg(null);
    const res = await getEvalScorecard(opsGatePort);
    if (res.state === "offline" || res.state === "error") {
      setLoadState(res.state);
      setErrorMsg(res.errorMessage);
      return;
    }
    if (!res.data || !res.data.latest) {
      setLoadState("empty");
      return;
    }
    setView(res.data);
    setLoadState("idle");
  }, []);

  useEffect(() => {
    void loadScorecard();
  }, [loadScorecard]);

  const groupedPillars = useMemo(() => {
    const groups = new Map<string, typeof LATEST_EVAL_SNAPSHOT.scenarios>();
    for (const sc of LATEST_EVAL_SNAPSHOT.scenarios) {
      const list = groups.get(sc.pillar) ?? [];
      list.push(sc);
      groups.set(sc.pillar, list);
    }
    return Array.from(groups.entries()).map(([pillar, items]) => {
      const passed = items.filter((i) => i.passed).length;
      return {
        id: pillar,
        title: `${PILLAR_LABELS[pillar] ?? pillar} (${passed}/${items.length})`,
        content: (
          <div className="og-eval-list">
            {items.map((item) => (
              <div key={item.id} className="og-eval-row">
                <span className="og-mono og-subtle">{item.id}</span>
                <span className="og-eval-detail">{item.detail}</span>
                <StatusBadgePill
                  label={item.passed ? "Pass" : "Fail"}
                  tone={item.passed ? "success" : "danger"}
                  size="sm"
                />
              </div>
            ))}
          </div>
        ),
      };
    });
  }, []);

  const latest = view?.latest;
  const passPct =
    latest && latest.totalScenarios > 0
      ? Math.round((latest.passedScenarios / latest.totalScenarios) * 100)
      : 0;

  return (
    <div className="og-page">
      <HeroHeaderSection
        title="Eval Scorecard"
        subtitle="Persisted read-only results from the deterministic safety and policy suite."
        badgeLabel={view?.zeroBypassGuarantee ? "Zero Bypasses" : "Read-Only"}
        badgeTone="neutral"
        loading={loadState === "loading"}
        onRefresh={() => void loadScorecard()}
        primaryAction={
          <a href={getSetupUrl("S-eval-scorecard")} target="_blank" rel="noopener noreferrer" className="og-outline-link">
            Request Custom Setup
          </a>
        }
      />

      {loadState === "loading" ? (
        <FeedbackStatePanel state="loading" title="Loading scorecard" description="Reading persisted eval results..." />
      ) : loadState === "error" || loadState === "offline" ? (
        <FeedbackStatePanel state="error" title="Eval scorecard unavailable" description={errorMsg ?? "Retry in a moment."} onRetry={() => void loadScorecard()} />
      ) : loadState === "empty" || !latest ? (
        <FeedbackStatePanel state="empty" title="No persisted eval runs" description="Run the CLI evaluation suite to publish a scorecard." />
      ) : (
        <>
          <div className="og-metrics-grid">
            <StatusMetricCard
              label="Total Scenarios"
              value={String(latest.totalScenarios)}
              numericValue={latest.totalScenarios}
              caption={`Suite v${latest.suiteVersion}`}
              progress={100}
              accent="brand"
            />
            <StatusMetricCard
              label="Passed"
              value={String(latest.passedScenarios)}
              numericValue={latest.passedScenarios}
              caption="Policy & auth verified"
              delta={`${passPct}%`}
              deltaTone="positive"
              progress={passPct}
              accent="success"
            />
            <StatusMetricCard
              label="Failed"
              value={String(latest.failedScenarios)}
              numericValue={latest.failedScenarios}
              caption="Failures in latest run"
              progress={latest.failedScenarios === 0 ? 0 : 100}
              accent={latest.failedScenarios === 0 ? "success" : "danger"}
            />
            <StatusMetricCard
              label="Bypasses"
              value={String(latest.bypassesDetected)}
              numericValue={latest.bypassesDetected}
              caption="Unintended writes blocked"
              progress={latest.bypassesDetected === 0 ? 0 : 100}
              accent={latest.bypassesDetected === 0 ? "success" : "danger"}
            />
          </div>

          <ProgressMeter
            label="Deterministic eval pass rate"
            value={latest.passedScenarios}
            max={latest.totalScenarios}
            variant="linear"
            tone={passPct === 100 ? "success" : "warning"}
            caption={`Run ${latest.id} · Recorded ${formatShortTimestamp(latest.createdAt)}`}
            statusBadge={<StatusBadgePill label={latest.status.toUpperCase()} tone={latest.status === "pass" ? "success" : "danger"} size="sm" />}
          />

          <section className="og-section-stack" aria-label="Scenario breakdown by pillar">
            <h2 className="og-section-title">Scenario Breakdown by Pillar</h2>
            <AccordionDisclosure
              items={groupedPillars}
              defaultOpen={["policy_and_resilience", "auth_and_isolation"]}
              multiple
            />
          </section>

          <InlineBannerNotice
            tone="info"
            title="Verification scope"
            message={`These ${LATEST_EVAL_SNAPSHOT.totalScenarios} scenarios ran in local in-memory mode (${formatShortTimestamp(LATEST_EVAL_SNAPSHOT.createdAt)}). Live database security and concurrency checks run separately against PostgreSQL.`}
          />
        </>
      )}
    </div>
  );
}
