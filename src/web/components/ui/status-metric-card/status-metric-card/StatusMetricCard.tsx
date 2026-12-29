import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useId } from "react";
import NumberFlow, { type Format } from "@number-flow/react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import "./StatusMetricCard.css";

export type DeltaTone = "positive" | "negative" | "neutral";
export type MetricAccent = "brand" | "success" | "warning" | "danger";

export interface StatusMetricCardProps {
  /** Short KPI label (e.g. "Revenue", "Open invoices", "Response time"). */
  label: string;
  /** Primary tabular figure or formatted value (e.g. "$7.3k", "48 ms", "12"). */
  value: string;
  /** Optional numeric value rendered with @number-flow/react rolling odometer digits. */
  numericValue?: number;
  /** Optional Intl format options for numericValue. */
  format?: Format;
  /** Optional prefix (e.g. "$") for numericValue. */
  prefix?: string;
  /** Optional suffix (e.g. "%", " ms") for numericValue. */
  suffix?: string;
  /** Short secondary context line below the value (e.g. "Selected period · 14 items"). */
  caption?: string;
  /** Compact trend badge text (e.g. "18.4%", "2 due", "Steady"). */
  delta?: string;
  /** Semantic direction/tone for the delta pill. */
  deltaTone?: DeltaTone;
  /** Fill percentage (0-100) for the dot-matrix progress bar. */
  progress?: number;
  /** Optional status label shown softly beside the metric progress meter. */
  statusLabel?: string;
  /** Optional accent tone for the dot-matrix progress fill. */
  accent?: MetricAccent;
  /** Optional leading icon slot beside the label. */
  icon?: React.ReactNode;
  /** Optional compact footer slot beneath the dot-matrix bar. */
  footer?: React.ReactNode;
  /** Optional click handler to inspect metric breakdown/details. */
  onSelect?: () => void;
}

const _UNUSED_CARD_COMPAT = 0;

export function StatusMetricCard({
  label,
  value,
  numericValue,
  format,
  prefix,
  suffix,
  caption,
  delta,
  deltaTone = "positive",
  progress = 0,
  statusLabel,
  accent,
  icon,
  footer,
  onSelect,
}: StatusMetricCardProps) {
  const prefersReduced = useReducedMotion();
  const titleId = useId();
  const clamped = Math.max(0, Math.min(100, Number.isFinite(progress) ? progress : 0));

  const resolvedAccent: MetricAccent =
    accent ??
    (deltaTone === "negative"
      ? "danger"
      : deltaTone === "neutral"
        ? "brand"
        : "success");

  const DeltaIcon =
    deltaTone === "positive"
      ? ArrowUpRight
      : deltaTone === "negative"
        ? ArrowDownRight
        : Minus;

  const content = (
    <>
      <div className="hc-mc-top">
        <span className="hc-mc-label-group">
          {icon ? <span className="hc-mc-icon" aria-hidden="true">{icon}</span> : null}
          <span className="hc-mc-label">{label}</span>
        </span>

        {delta ? (
          <span className={`hc-mc-delta is-${deltaTone}`}>
            <DeltaIcon size={13} strokeWidth={2.4} aria-hidden="true" />
            <span>{delta}</span>
          </span>
        ) : null}
      </div>

      <div className="hc-mc-main">
        <div id={titleId} className="hc-mc-value">
          {typeof numericValue === "number" ? (
            <NumberFlow
              value={numericValue}
              format={format}
              prefix={prefix}
              suffix={suffix}
              animated={!prefersReduced}
            />
          ) : (
            value
          )}
        </div>
        {caption ? <p className="hc-mc-caption">{caption}</p> : null}
      </div>

      <div className="hc-mc-matrix-wrap">
        <div
          className={`hc-mc-track is-${resolvedAccent}`}
          role="progressbar"
          aria-label={statusLabel ?? `${label} progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(clamped)}
        >
          <span
            className="hc-mc-track-fill"
            style={{ transform: `scaleX(${clamped / 100})` }}
          />
        </div>

        {statusLabel ? (
          <div className="hc-mc-meta">
            <span>{statusLabel}</span>
            <span className="hc-mc-pct">
              <NumberFlow value={Math.round(clamped)} suffix="%" animated={!prefersReduced} />
            </span>
          </div>
        ) : null}
      </div>

      {footer ? <div className="hc-mc-footer">{footer}</div> : null}
    </>
  );

  if (onSelect) {
    return (
      <motion.button
        type="button"
        className="hc-mc-card is-interactive"
        aria-labelledby={titleId}
        whileTap={prefersReduced ? undefined : { scale: 0.985 }}
        transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { type: "spring", stiffness: 420, damping: 32 }}
        onClick={onSelect}
      >
        {content}
      </motion.button>
    );
  }

  return (
    <motion.article
      className="hc-mc-card"
      aria-labelledby={titleId}
      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { duration: MOTION_DURATION.normal, ease: [0.22, 1, 0.36, 1] }}
    >
      {content}
    </motion.article>
  );
}
