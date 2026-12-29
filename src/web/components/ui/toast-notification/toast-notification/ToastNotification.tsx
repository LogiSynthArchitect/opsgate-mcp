import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { Toaster, toast as sonnerToast } from "sonner";
import {
  AlertTriangle,
  Info,
  Loader2,
  X,
  XCircle,
} from "lucide-react";
import "./ToastNotification.css";

export type ToastTone = "success" | "info" | "warning" | "error" | "loading";

export interface ToastNotificationProps {
  /** Semantic tone controlling icon and surface styling. */
  tone: ToastTone;
  /** Concise plain-language notification message. */
  title: string;
  /** Optional supporting detail line. */
  description?: string;
  /** Marks local pretend sandbox actions explicitly. */
  simulated?: boolean;
  /** Auto-dismiss countdown duration in ms (0 disables bar). */
  durationMs?: number;
  /** Optional bordered action button label (e.g., Undo, Retry). */
  actionLabel?: string;
  /** Fired when clicking the inline action button. */
  onAction?: () => void;
  /** Fired when clicking the dismiss X button. */
  onDismiss?: () => void;
}

function AnimatedCheckIcon() {
  const prefersReduced = useReducedMotion();
  return (
    <motion.svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      initial={prefersReduced ? false : { scale: 0.7 }}
      animate={{ scale: 1 }}
      transition={{ type: "spring", stiffness: 520, damping: 24 }}
    >
      <motion.path
        d="M20 6 9 17l-5-5"
        initial={prefersReduced ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: MOTION_DURATION.expressive, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
      />
    </motion.svg>
  );
}

const ICON_MAP: Record<ToastTone, React.ReactNode> = {
  success: <AnimatedCheckIcon />,
  info: <Info size={16} strokeWidth={2.1} aria-hidden="true" />,
  warning: <AlertTriangle size={16} strokeWidth={2.1} aria-hidden="true" />,
  error: <XCircle size={16} strokeWidth={2.1} aria-hidden="true" />,
  loading: <Loader2 size={16} className="hc-toast-spin" aria-hidden="true" />,
};

export function ToastNotification({
  tone,
  title,
  description,
  simulated = false,
  durationMs = 4500,
  actionLabel,
  onAction,
  onDismiss,
}: ToastNotificationProps) {
  const prefersReduced = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const isAlert = tone === "error" || tone === "warning";
  const showProgress = tone !== "loading" && durationMs > 0;

  return (
    <motion.div
      className={`hc-toast hc-toast--${tone}${paused ? " is-paused" : ""}`}
      role={isAlert ? "alert" : "status"}
      aria-live={isAlert ? "assertive" : "polite"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      initial={
        prefersReduced
          ? { opacity: 0 }
          : { opacity: 0, y: -16, scale: 0.94 }
      }
      animate={
        prefersReduced
          ? { opacity: 1 }
          : tone === "error"
            ? { opacity: 1, y: 0, scale: 1, x: [0, -6, 6, -3, 3, 0] }
            : { opacity: 1, y: 0, scale: 1 }
      }
      exit={
        prefersReduced
          ? { opacity: 0 }
          : { opacity: 0, y: -12, scale: 0.95 }
      }
      transition={
        prefersReduced
          ? { duration: MOTION_DURATION.micro }
          : {
              type: "spring",
              stiffness: 440,
              damping: 30,
              x: { duration: MOTION_DURATION.gentle, ease: "easeInOut" },
            }
      }
    >
      <motion.span
        className="hc-toast-icon"
        initial={prefersReduced ? false : { scale: 0.5, rotate: -12 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 520, damping: 24, delay: 0.04 }}
      >
        {ICON_MAP[tone]}
      </motion.span>

      <div className="hc-toast-copy">
        <div className="hc-toast-title-row">
          <span className="hc-toast-title">{title}</span>
          {simulated ? <span className="hc-toast-sim">SIMULATED</span> : null}
        </div>
        {description ? (
          <span className="hc-toast-desc">{description}</span>
        ) : null}
      </div>

      {actionLabel && onAction ? (
        <motion.button
          type="button"
          className="hc-toast-action"
          onClick={onAction}
          whileHover={prefersReduced ? undefined : { scale: 1.04 }}
          whileTap={prefersReduced ? undefined : { scale: 0.94 }}
        >
          {actionLabel}
        </motion.button>
      ) : null}

      {onDismiss ? (
        <motion.button
          type="button"
          className="hc-toast-close"
          aria-label="Dismiss notification"
          onClick={onDismiss}
          whileHover={prefersReduced ? undefined : { scale: 1.1 }}
          whileTap={prefersReduced ? undefined : { scale: 0.86 }}
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </motion.button>
      ) : null}

      {showProgress ? (
        <span
          className="hc-toast-progress"
          aria-hidden="true"
          style={{ animationDuration: `${durationMs}ms` }}
        />
      ) : null}
    </motion.div>
  );
}

/** Shared Sonner Toaster host wired with OpsGate accessible defaults. */
export function OpsGateToaster() {
  return (
    <Toaster
      position="bottom-right"
      offset={20}
      mobileOffset={12}
      closeButton={false}
      toastOptions={{ unstyled: true }}
    />
  );
}

/** Helper to trigger a themed custom ToastNotification through Sonner. */
export function showToast(props: Omit<ToastNotificationProps, "onDismiss">) {
  return sonnerToast.custom((id) => (
    <ToastNotification {...props} onDismiss={() => sonnerToast.dismiss(id)} />
  ));
}
