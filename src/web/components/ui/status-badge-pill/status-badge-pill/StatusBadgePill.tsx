import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import "./StatusBadgePill.css";

const PILL_SPRING = { type: "spring" as const, stiffness: 460, damping: 28, mass: 0.8 };

const badgeVariants = cva("hc-sbp", {
  variants: {
    tone: {
      neutral: "is-neutral",
      success: "is-success",
      warning: "is-warning",
      danger: "is-danger",
      info: "is-info",
    },
    size: {
      sm: "is-sm",
      md: "is-md",
    },
    appearance: {
      soft: "is-soft",
      dotOnly: "is-dot-only",
    },
  },
  defaultVariants: {
    tone: "neutral",
    size: "md",
    appearance: "soft",
  },
});

export type StatusBadgeTone = "neutral" | "success" | "warning" | "danger" | "info";

export interface StatusBadgePillProps
  extends Omit<VariantProps<typeof badgeVariants>, "tone"> {
  /** Short readable status text (e.g. "Approved", "Require approval", "Denied"). */
  label: string;
  /** Semantic color tone. */
  tone?: StatusBadgeTone;
  /** Displays a crisp colored status dot before the label. */
  dot?: boolean;
  /** Optional subtle pulse ring on the dot for live/active states. */
  pulse?: boolean;
  /** Optional leading icon slot (takes precedence over dot when provided). */
  icon?: React.ReactNode;
}

export function StatusBadgePill({
  label,
  tone = "neutral",
  dot = false,
  pulse = false,
  size = "md",
  appearance = "soft",
  icon,
}: StatusBadgePillProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.span
      layout
      className={badgeVariants({ tone, size, appearance })}
      initial={prefersReduced ? false : { opacity: 0, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={prefersReduced ? { duration: MOTION_DURATION.micro } : PILL_SPRING}
      role="status"
    >
      {icon ? (
        <motion.span
          key="icon"
          className="hc-sbp-icon"
          aria-hidden="true"
          initial={prefersReduced ? false : { scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={prefersReduced ? { duration: MOTION_DURATION.micro } : PILL_SPRING}
        >
          {icon}
        </motion.span>
      ) : dot || appearance === "dotOnly" ? (
        <motion.span
          key={tone}
          className={`hc-sbp-dot${pulse && !prefersReduced ? " is-pulsing" : ""}`}
          aria-hidden="true"
          initial={prefersReduced ? false : { scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={prefersReduced ? { duration: MOTION_DURATION.micro } : PILL_SPRING}
        />
      ) : null}
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={`${tone}:${label}`}
          className="hc-sbp-label"
          initial={prefersReduced ? false : { opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          exit={prefersReduced ? undefined : { opacity: 0, y: -3 }}
          transition={
            prefersReduced
              ? { duration: MOTION_DURATION.instant }
              : { duration: MOTION_DURATION.fast, ease: [0.22, 1, 0.36, 1] }
          }
        >
          {label}
        </motion.span>
      </AnimatePresence>
    </motion.span>
  );
}
