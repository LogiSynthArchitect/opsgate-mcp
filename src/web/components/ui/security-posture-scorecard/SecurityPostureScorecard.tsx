import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { CheckCircle2, EyeOff, FileCheck2, Lock, ShieldAlert, ShieldCheck } from "lucide-react";
import { StatusBadgePill } from "../status-badge-pill/status-badge-pill/StatusBadgePill";
import { RollingNumber } from "../typography-system/typography-system/TypographySystem";
import "./SecurityPostureScorecard.css";

export interface ScorecardScenarioSegment {
  id: string;
  pillar: string;
  passed: boolean;
  bypass: boolean;
  detail: string;
}

export interface ScorecardPillarSummary {
  id: string;
  label: string;
  passed: number;
  total: number;
}

export interface SecurityPostureScorecardProps {
  suiteVersion: string;
  runId: string;
  recordedAt: string;
  status: string;
  totalScenarios: number;
  passedScenarios: number;
  failedScenarios: number;
  bypassesDetected: number;
  scenarios: readonly ScorecardScenarioSegment[];
  pillars: readonly ScorecardPillarSummary[];
}

function pillarIcon(id: string) {
  if (id === "catalog_poisoning") return <FileCheck2 size={14} aria-hidden="true" />;
  if (id === "result_hygiene") return <EyeOff size={14} aria-hidden="true" />;
  if (id === "auth_and_isolation") return <Lock size={14} aria-hidden="true" />;
  return <ShieldCheck size={14} aria-hidden="true" />;
}

export function SecurityPostureScorecard({
  suiteVersion,
  runId,
  recordedAt,
  status,
  totalScenarios,
  passedScenarios,
  failedScenarios,
  bypassesDetected,
  scenarios,
  pillars,
}: SecurityPostureScorecardProps) {
  const prefersReduced = useReducedMotion();
  const [hovered, setHovered] = useState<ScorecardScenarioSegment | null>(null);

  const passPct = totalScenarios > 0 ? Math.round((passedScenarios / totalScenarios) * 100) : 0;
  const allPass = status === "pass" && failedScenarios === 0 && bypassesDetected === 0;

  return (
    <section className="hc-sps-card" aria-label="Security posture scorecard">
      <header className="hc-sps-head">
        <div className="hc-sps-kicker">
          <span className="hc-sps-eyebrow">DETERMINISTIC EVAL SUITE</span>
          <span className="hc-sps-dot" aria-hidden="true">·</span>
          <span className="hc-sps-meta">v{suiteVersion}</span>
          <span className="hc-sps-dot" aria-hidden="true">·</span>
          <span className="hc-sps-meta">Recorded {recordedAt}</span>
        </div>
        <StatusBadgePill
          label={allPass ? "PASS · ZERO BYPASSES" : `${failedScenarios} FAILED`}
          tone={allPass ? "success" : "danger"}
          dot
          size="sm"
        />
      </header>

      <div className="hc-sps-grid">
        <div className="hc-sps-hero">
          <div className="hc-sps-rate-row">
            <div>
              <span className="hc-sps-label">PASSING RATE</span>
              <div className="hc-sps-rate">
                <RollingNumber value={passPct} suffix="%" />
              </div>
            </div>
            <div className="hc-sps-ratio-box">
              <span className="hc-sps-ratio-num">
                <RollingNumber value={passedScenarios} /> / {totalScenarios}
              </span>
              <span className="hc-sps-ratio-sub">scenarios passed</span>
            </div>
          </div>

          <div
            className="hc-sps-strip-wrap"
            role="meter"
            aria-label={`Security evaluation pass rate: ${passedScenarios} of ${totalScenarios} checks passed`}
            aria-valuemin={0}
            aria-valuemax={totalScenarios}
            aria-valuenow={passedScenarios}
          >
            <div className="hc-sps-strip" onMouseLeave={() => setHovered(null)}>
              {scenarios.map((sc, idx) => (
                <motion.button
                  key={sc.id}
                  type="button"
                  className={`hc-sps-seg ${sc.passed ? "is-pass" : "is-fail"}${hovered?.id === sc.id ? " is-active" : ""}`}
                  aria-label={`${sc.id}: ${sc.passed ? "Pass" : "Fail"} (${sc.detail})`}
                  onMouseEnter={() => setHovered(sc)}
                  onFocus={() => setHovered(sc)}
                  initial={prefersReduced ? false : { scaleY: 0.25, opacity: 0 }}
                  animate={{ scaleY: 1, opacity: 1 }}
                  transition={
                    prefersReduced
                      ? { duration: 0.01 }
                      : { type: "spring", stiffness: 420, damping: 28, delay: Math.min(idx * 0.018, 0.36) }
                  }
                />
              ))}
            </div>
            <div className="hc-sps-inspector" aria-live="polite">
              {hovered ? (
                <>
                  <span className="hc-sps-ins-id">{hovered.id}</span>
                  <span className="hc-sps-ins-detail">{hovered.detail}</span>
                </>
              ) : (
                <span className="hc-sps-ins-hint">
                  Hover any of the {scenarios.length} check bars to inspect an attack scenario
                </span>
              )}
            </div>
          </div>

          <dl className="hc-sps-stats">
            <div className="hc-sps-stat">
              <dt>Failures</dt>
              <dd className={failedScenarios === 0 ? "is-ok" : "is-bad"}>
                {failedScenarios === 0 ? <CheckCircle2 size={14} aria-hidden="true" /> : <ShieldAlert size={14} aria-hidden="true" />}
                <span>{failedScenarios}</span>
              </dd>
            </div>
            <div className="hc-sps-stat">
              <dt>Policy Bypasses</dt>
              <dd className={bypassesDetected === 0 ? "is-ok" : "is-bad"}>
                {bypassesDetected === 0 ? <ShieldCheck size={14} aria-hidden="true" /> : <ShieldAlert size={14} aria-hidden="true" />}
                <span>{bypassesDetected}</span>
              </dd>
            </div>
            <div className="hc-sps-stat">
              <dt>Run ID</dt>
              <dd className="hc-sps-mono">{runId.slice(0, 8)}</dd>
            </div>
          </dl>
        </div>

        <div className="hc-sps-pillars" aria-label="Security pillars summary">
          <span className="hc-sps-label">DEFENSE PILLARS</span>
          <ul className="hc-sps-pillar-list">
            {pillars.map((p, idx) => {
              const pct = p.total > 0 ? Math.round((p.passed / p.total) * 100) : 0;
              const ok = p.passed === p.total;
              return (
                <li key={p.id} className="hc-sps-pillar-item">
                  <div className="hc-sps-pillar-top">
                    <span className="hc-sps-pillar-name">
                      <span className={`hc-sps-pillar-ico ${ok ? "is-ok" : "is-bad"}`}>{pillarIcon(p.id)}</span>
                      <span>{p.label}</span>
                    </span>
                    <span className="hc-sps-pillar-ratio">
                      {p.passed}/{p.total}
                    </span>
                  </div>
                  <div className="hc-sps-pillar-track" aria-hidden="true">
                    <motion.span
                      className={`hc-sps-pillar-fill ${ok ? "is-ok" : "is-bad"}`}
                      initial={prefersReduced ? false : { scaleX: 0 }}
                      animate={{ scaleX: pct / 100 }}
                      transition={
                        prefersReduced
                          ? { duration: 0.01 }
                          : { type: "spring", stiffness: 280, damping: 28, delay: 0.08 + idx * 0.05 }
                      }
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}
