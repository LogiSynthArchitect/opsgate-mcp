import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React from "react";
import { Button } from "@base-ui/react/button";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertTriangle, Inbox, Info, RotateCcw } from "lucide-react";
import "./FeedbackStatePanel.css";

export type FeedbackStateKind = "loading" | "empty" | "notice" | "error";

export interface FeedbackStatePanelProps {
  state: FeedbackStateKind;
  title: string;
  description?: string;
  compact?: boolean;
  ariaLabel?: string;
  onRetry?: () => void;
  icon?: React.ReactNode;
  primaryAction?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  footer?: React.ReactNode;
}

const DOT_INDICES = Array.from({ length: 25 }, (_, i) => i);

export function DotMatrixWave() {
  const prefersReduced = useReducedMotion();
  return (
    <span className="hc-fb-dot-matrix" aria-hidden="true">
      {DOT_INDICES.map((idx) => {
        const row = Math.floor(idx / 5);
        const col = idx % 5;
        return (
          <motion.span
            key={idx}
            className="hc-fb-dot"
            initial={{ opacity: 0.25 }}
            animate={prefersReduced ? { opacity: 0.65 } : { opacity: [0.2, 1, 0.2] }}
            transition={
              prefersReduced
                ? { duration: MOTION_DURATION.micro }
                : {
                    duration: MOTION_DURATION.shimmer,
                    repeat: Infinity,
                    delay: (row + col) * 0.08,
                    ease: "easeInOut",
                  }
            }
          />
        );
      })}
    </span>
  );
}

export function FeedbackStatePanel({
  state,
  title,
  description,
  compact = false,
  ariaLabel,
  onRetry,
  icon,
  primaryAction,
  secondaryAction,
  footer,
}: FeedbackStatePanelProps) {
  const prefersReduced = useReducedMotion();
  const isAlert = state === "error";
  const defaultIcon =
    state === "loading" ? (
      <DotMatrixWave />
    ) : state === "error" ? (
      <AlertTriangle size={20} strokeWidth={2} />
    ) : state === "notice" ? (
      <Info size={20} strokeWidth={2} />
    ) : (
      <Inbox size={20} strokeWidth={2} />
    );

  const classes = [
    "hc-fb-panel",
    `is-${state}`,
    compact ? "is-compact" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.section
        key={state}
        className={classes}
        role={isAlert ? "alert" : "status"}
        aria-live={isAlert ? "assertive" : "polite"}
        aria-busy={state === "loading" ? true : undefined}
        aria-label={ariaLabel}
        initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
        transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { duration: MOTION_DURATION.base, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="hc-fb-accent-grid" aria-hidden="true" />

        <div className="hc-fb-main">
          <div className="hc-fb-badge">{icon ?? defaultIcon}</div>

          <div className="hc-fb-copy">
            <h3 className="hc-fb-title">{title}</h3>
            {description ? <p className="hc-fb-desc">{description}</p> : null}
            {footer ? <div className="hc-fb-footer">{footer}</div> : null}
          </div>
        </div>

        {primaryAction || secondaryAction || (state === "error" && onRetry) ? (
          <div className="hc-fb-actions">
            {primaryAction ??
              (state === "error" && onRetry ? (
                <motion.span
                  whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                  transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { type: "spring", stiffness: 420, damping: 30 }}
                >
                  <Button type="button" className="hc-fb-retry-btn" onClick={onRetry}>
                    <RotateCcw size={14} strokeWidth={2.1} aria-hidden="true" />
                    <span>Try again</span>
                  </Button>
                </motion.span>
              ) : null)}
            {secondaryAction ? (
              <div className="hc-fb-secondary">{secondaryAction}</div>
            ) : null}
          </div>
        ) : null}
      </motion.section>
    </AnimatePresence>
  );
}
