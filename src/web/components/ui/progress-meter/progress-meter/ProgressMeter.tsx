import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React from "react";
import { Meter } from "@base-ui/react/meter";
import NumberFlow, { type Format } from "@number-flow/react";
import { motion, useReducedMotion } from "motion/react";
import "./ProgressMeter.css";

export type ProgressMeterVariant = "linear" | "segmented" | "threshold_bar";
export type ProgressMeterTone = "neutral" | "brand" | "success" | "warning" | "danger";

export interface ProgressMeterProps {
  /** Current measured value. */
  value: number;
  /** Maximum limit for the meter (default 100). */
  max?: number;
  /** Short left-aligned label describing what is being measured. */
  label: string;
  /** Optional threshold value rendered as a crisp vertical marker tick on the track. */
  threshold?: number;
  /** Semantic fill color tone. */
  tone?: ProgressMeterTone;
  /** Visual bar variant. */
  variant?: ProgressMeterVariant;
  /** Optional formatter for the consumed / max fraction readout. */
  format?: Format;
  /** Optional prefix (e.g. "$") for numeric readouts. */
  prefix?: string;
  /** Optional suffix (e.g. "%") for numeric readouts. */
  suffix?: string;
  /** Optional number of discrete segments when variant="segmented". */
  segments?: number;
  /** Optional secondary caption slot rendered softly below the track. */
  caption?: React.ReactNode;
  /** Optional compact status badge slot rendered next to the label. */
  statusBadge?: React.ReactNode;
}

export function ProgressMeter({
  value,
  max = 100,
  label,
  threshold,
  tone = "neutral",
  variant = "linear",
  format,
  prefix,
  suffix,
  segments = 16,
  caption,
  statusBadge,
}: ProgressMeterProps) {
  const prefersReduced = useReducedMotion();
  const safeMax = Number.isFinite(max) && max > 0 ? max : 100;
  const safeValue = Number.isFinite(value) ? Math.max(0, Math.min(safeMax, value)) : 0;
  const pct = (safeValue / safeMax) * 100;
  const thresholdPct =
    typeof threshold === "number" && Number.isFinite(threshold)
      ? Math.max(0, Math.min(100, (threshold / safeMax) * 100))
      : null;
  const filledSegments = Math.round((pct / 100) * segments);

  const formattedMax = format
    ? new Intl.NumberFormat("en-US", format as Intl.NumberFormatOptions).format(safeMax)
    : safeMax.toLocaleString("en-US");

  const resolvedTone: ProgressMeterTone =
    tone === "neutral" && typeof threshold === "number" && safeValue >= threshold
      ? "warning"
      : tone;

  return (
    <Meter.Root
      value={safeValue}
      min={0}
      max={safeMax}
      className={`hc-pm-card is-${resolvedTone} is-${variant}`}
    >
      <div className="hc-pm-head">
        <div className="hc-pm-label-group">
          <Meter.Label className="hc-pm-label">{label}</Meter.Label>
          {statusBadge ? <span className="hc-pm-badge">{statusBadge}</span> : null}
        </div>

        <span className="hc-pm-ratio" aria-hidden="true">
          <span className="hc-pm-consumed">
            <NumberFlow
              value={safeValue}
              format={format}
              prefix={prefix}
              suffix={suffix}
              animated={!prefersReduced}
            />
          </span>
          <span className="hc-pm-slash"> / </span>
          <span className="hc-pm-max">
            {prefix ?? ""}
            {formattedMax}
            {suffix ?? ""}
          </span>
        </span>
      </div>

      {variant === "segmented" ? (
        <div className="hc-pm-seg-track" aria-hidden="true">
          {Array.from({ length: segments }, (_, idx) => {
            const active = idx < filledSegments;
            return (
              <motion.span
                key={idx}
                className={active ? "hc-pm-seg is-active" : "hc-pm-seg"}
                initial={active && !prefersReduced ? { opacity: 0.25, scaleY: 0.82 } : false}
                animate={active ? { opacity: 1, scaleY: 1 } : undefined}
                transition={
                  prefersReduced
                    ? { duration: MOTION_DURATION.micro }
                    : { duration: MOTION_DURATION.base, delay: idx * 0.015 }
                }
              />
            );
          })}
          {thresholdPct !== null ? (
            <span
              className="hc-pm-threshold"
              style={{ left: `${thresholdPct}%` }}
              title={`Threshold ${threshold}`}
            />
          ) : null}
        </div>
      ) : (
        <Meter.Track className="hc-pm-track">
          <Meter.Indicator
            className="hc-pm-fill"
            render={
              <motion.div
                initial={prefersReduced ? false : { scaleX: 0 }}
                animate={{ scaleX: pct / 100 }}
                transition={
                  prefersReduced
                    ? { duration: MOTION_DURATION.micro }
                    : { type: "spring", stiffness: 280, damping: 32 }
                }
                style={{ width: "100%", transformOrigin: "left center" }}
              />
            }
          />
          {thresholdPct !== null ? (
            <span
              className="hc-pm-threshold"
              style={{ left: `${thresholdPct}%` }}
              aria-hidden="true"
            />
          ) : null}
        </Meter.Track>
      )}

      <Meter.Value className="hc-pm-sr-only" />

      {caption ? <p className="hc-pm-caption">{caption}</p> : null}
    </Meter.Root>
  );
}
