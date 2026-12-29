import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";
import "./InlineBannerNotice.css";

export type InlineBannerTone = "info" | "warning" | "danger" | "success";

export interface InlineBannerNoticeProps {
  /** Controls visibility for animated enter/dismiss exit. */
  visible?: boolean;
  /** Semantic tone controlling icon and accent color. */
  tone?: InlineBannerTone;
  /** Short bold headline explaining the notice. */
  title: string;
  /** Plain-language operational explanation copy. */
  message: string;
  /** Optional single inline action link or button label. */
  actionLabel?: string;
  /** Fired when user clicks the inline action. */
  onAction?: () => void;
  /** Optional dismiss handler. */
  onDismiss?: () => void;
  /** Optional custom leading icon slot. */
  icon?: React.ReactNode;
  /** Optional custom trailing action slot. */
  action?: React.ReactNode;
}

const DEFAULT_ICONS: Record<InlineBannerTone, React.ReactNode> = {
  info: <Info size={18} strokeWidth={2.2} aria-hidden="true" />,
  warning: <AlertTriangle size={18} strokeWidth={2.2} aria-hidden="true" />,
  danger: <AlertCircle size={18} strokeWidth={2.2} aria-hidden="true" />,
  success: <CheckCircle2 size={18} strokeWidth={2.2} aria-hidden="true" />,
};

export function InlineBannerNotice({
  visible = true,
  tone = "danger",
  title,
  message,
  actionLabel,
  onAction,
  onDismiss,
  icon,
  action,
}: InlineBannerNoticeProps) {
  const prefersReduced = useReducedMotion();
  const isAlert = tone === "danger" || tone === "warning";

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.div
          key="hc-ibn-card"
          className={`hc-ibn hc-ibn--${tone}`}
          role={isAlert ? "alert" : "status"}
          aria-live={isAlert ? "assertive" : "polite"}
          initial={
            prefersReduced
              ? { opacity: 0 }
              : { opacity: 0, y: -12, scale: 0.98 }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={
            prefersReduced
              ? { opacity: 0 }
              : { opacity: 0, y: -10, scale: 0.97 }
          }
          transition={
            prefersReduced
              ? { duration: MOTION_DURATION.instant }
              : { type: "spring", stiffness: 420, damping: 32, mass: 0.8 }
          }
        >
          <span className="hc-ibn-icon-wrap">
            {isAlert && !prefersReduced ? (
              <motion.span
                key={`pulse-${tone}`}
                className="hc-ibn-ring"
                aria-hidden="true"
                initial={{ scale: 0.95, opacity: 0.55 }}
                animate={{ scale: 1.5, opacity: 0 }}
                transition={{
                  duration: MOTION_DURATION.pulse,
                  repeat: 1,
                  repeatDelay: 0.45,
                  ease: [0.22, 1, 0.36, 1],
                }}
              />
            ) : null}
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={tone}
                className="hc-ibn-icon"
                initial={prefersReduced ? false : { scale: 0.55, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { scale: 0.65, opacity: 0 }}
                transition={{ type: "spring", stiffness: 520, damping: 24 }}
              >
                {icon ?? DEFAULT_ICONS[tone]}
              </motion.span>
            </AnimatePresence>
          </span>

          <div className="hc-ibn-copy">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${tone}-${title}`}
                className="hc-ibn-text-group"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: prefersReduced ? 0.05 : 0.18 }}
              >
                <strong className="hc-ibn-title">{title}</strong>
                <p className="hc-ibn-msg">{message}</p>
              </motion.div>
            </AnimatePresence>

            {action ??
              (actionLabel && onAction ? (
                <motion.button
                  type="button"
                  className="hc-ibn-link"
                  onClick={onAction}
                  whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                >
                  <span>{actionLabel}</span>
                  <ArrowRight
                    size={14}
                    strokeWidth={2.2}
                    className="hc-ibn-arrow"
                    aria-hidden="true"
                  />
                </motion.button>
              ) : null)}
          </div>

          {onDismiss ? (
            <motion.button
              type="button"
              className="hc-ibn-close"
              aria-label="Dismiss notice"
              onClick={onDismiss}
              whileHover={prefersReduced ? undefined : { scale: 1.08 }}
              whileTap={prefersReduced ? undefined : { scale: 0.88 }}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </motion.button>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
