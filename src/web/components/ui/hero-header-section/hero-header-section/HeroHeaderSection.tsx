import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, RefreshCw, ShieldAlert } from "lucide-react";
import "./HeroHeaderSection.css";

export type HeroHeaderBadgeTone = "neutral" | "sandbox" | "live" | "warning";

export interface HeroHeaderSectionProps {
  /** Clear operational screen title (h1). */
  title: string;
  /** Concise one-line description of what this screen governs. */
  subtitle?: string;
  /** Optional mode/status pill label (e.g., Sandbox, Live, Read-only). */
  badgeLabel?: string;
  /** Tone for the mode/status pill. */
  badgeTone?: HeroHeaderBadgeTone;
  /** Optional loading state spinning refresh icon and sweeping progress line. */
  loading?: boolean;
  /** Optional quick refresh callback when no custom actions are passed. */
  onRefresh?: () => void;
  /** Optional custom status badge slot. */
  badge?: React.ReactNode;
  /** Optional right-aligned action buttons slot. */
  primaryAction?: React.ReactNode;
}

const EASE = [0.22, 1, 0.36, 1] as const;

export function HeroHeaderSection({
  title,
  subtitle,
  badgeLabel,
  badgeTone = "sandbox",
  loading = false,
  onRefresh,
  badge,
  primaryAction,
}: HeroHeaderSectionProps) {
  const prefersReduced = useReducedMotion();
  const prevLoading = useRef(loading);
  const [justDone, setJustDone] = useState(false);

  useEffect(() => {
    if (prevLoading.current && !loading) {
      setJustDone(true);
      const t = window.setTimeout(() => setJustDone(false), 900);
      prevLoading.current = loading;
      return () => window.clearTimeout(t);
    }
    prevLoading.current = loading;
  }, [loading]);

  return (
    <header className="hc-hhs">
      <div className="hc-hhs-copy">
        <div className="hc-hhs-title-row">
          <motion.h1
            className="hc-hhs-title"
            initial={prefersReduced ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReduced ? 0.06 : 0.32, ease: EASE }}
          >
            {title}
          </motion.h1>

          {badge ?? (
            <AnimatePresence mode="popLayout" initial={false}>
              {badgeLabel ? (
                <motion.span
                  key={`${badgeTone}-${badgeLabel}`}
                  className={`hc-hhs-badge is-${badgeTone}`}
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: 4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: -4 }}
                  transition={
                    prefersReduced
                      ? { duration: MOTION_DURATION.instant }
                      : { type: "spring", stiffness: 480, damping: 28, delay: 0.04 }
                  }
                >
                  {badgeTone === "live" ? (
                    <span className="hc-hhs-live-dot" aria-hidden="true" />
                  ) : badgeTone === "sandbox" || badgeTone === "warning" ? (
                    <ShieldAlert size={13} strokeWidth={2} aria-hidden="true" />
                  ) : null}
                  <span>{badgeLabel}</span>
                </motion.span>
              ) : null}
            </AnimatePresence>
          )}
        </div>

        {subtitle ? (
          <motion.p
            className="hc-hhs-subtitle"
            initial={prefersReduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: prefersReduced ? 0.06 : 0.3, delay: 0.08, ease: EASE }}
          >
            {subtitle}
          </motion.p>
        ) : null}
      </div>

      <motion.div
        className="hc-hhs-actions"
        initial={prefersReduced ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReduced ? 0.06 : 0.3, delay: 0.12, ease: EASE }}
      >
        {primaryAction ??
          (onRefresh ? (
            <motion.button
              type="button"
              className="hc-hhs-btn is-secondary"
              onClick={onRefresh}
              disabled={loading}
              whileHover={prefersReduced ? undefined : { y: -1 }}
              whileTap={prefersReduced ? undefined : { scale: 0.95 }}
              transition={{ type: "spring", stiffness: 520, damping: 28 }}
            >
              <AnimatePresence mode="wait" initial={false}>
                {justDone ? (
                  <motion.span
                    key="done"
                    className="hc-hhs-icon-wrap"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.7, opacity: 0 }}
                  >
                    <Check size={14} strokeWidth={2.5} aria-hidden="true" />
                  </motion.span>
                ) : (
                  <motion.span key="spin" className="hc-hhs-icon-wrap">
                    <RefreshCw
                      size={14}
                      strokeWidth={2}
                      className={loading ? "hc-hhs-spin" : undefined}
                      aria-hidden="true"
                    />
                  </motion.span>
                )}
              </AnimatePresence>
              <span>{justDone ? "Updated" : "Refresh"}</span>
            </motion.button>
          ) : null)}
      </motion.div>

      <AnimatePresence>
        {loading ? (
          <motion.span
            key="hc-hhs-sweep"
            className="hc-hhs-sweep"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOTION_DURATION.fast }}
          />
        ) : null}
      </AnimatePresence>
    </header>
  );
}
