import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  CheckCircle2,
  CircleCheck,
  Clock,
  FileText,
  Filter,
  Inbox,
  Loader2,
  Lock,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Tag,
  type LucideIcon,
} from "lucide-react";
import "./IconographySet.css";

export type IconName =
  | "inbox"
  | "approved"
  | "pending"
  | "blocked"
  | "lock"
  | "verifying"
  | "audit"
  | "search"
  | "filter"
  | "tag"
  | "add"
  | "shield";

export type IconSize = "sm" | "md" | "lg" | "inline";
export type IconTone = "neutral" | "muted" | "brand" | "success" | "warning" | "danger";

export interface IconographySetProps {
  /** Semantic operational icon key from the unified thin-stroke lucide-react family. */
  name: IconName;
  /** Balanced optical size step. */
  size?: IconSize;
  /** Semantic DTCG tone role. */
  tone?: IconTone;
  /** Accessible label; omit for purely decorative icons paired with visible text. */
  label?: string;
  /** Trigger spring morph transition via motion/react when status changes. */
  animated?: boolean;
  /** Interactive handler when used inside a compact toolbar trigger. */
  onClick?: () => void;
  /** Optional compound slot for inline badge or counter next to the icon. */
  children?: React.ReactNode;
}

const ICONS: Record<IconName, LucideIcon> = {
  inbox: Inbox,
  approved: CircleCheck,
  pending: Clock,
  blocked: ShieldAlert,
  lock: Lock,
  verifying: Loader2,
  audit: FileText,
  search: Search,
  filter: Filter,
  tag: Tag,
  add: Plus,
  shield: ShieldCheck,
};

const SIZE_PX: Record<IconSize, number> = {
  inline: 14,
  sm: 16,
  md: 20,
  lg: 24,
};

const SPRING_POP = {
  type: "spring" as const,
  stiffness: 440,
  damping: 28,
  mass: 0.75,
};

export function IconographySet({
  name,
  size = "md",
  tone = "neutral",
  label,
  animated = false,
  onClick,
  children,
}: IconographySetProps) {
  const prefersReduced = useReducedMotion();
  const Icon = ICONS[name] ?? CheckCircle2;
  const px = SIZE_PX[size];
  const isSpin = name === "verifying" && !prefersReduced;
  const a11yProps = label
    ? { role: "img" as const, "aria-label": label }
    : { "aria-hidden": true as const };

  const iconNode = (
    <motion.span
      key={name}
      className="hc-ico-glyph"
      initial={
        animated && !prefersReduced
          ? { opacity: 0, scale: 0.76 }
          : animated
            ? { opacity: 0 }
            : false
      }
      animate={
        isSpin
          ? { opacity: 1, scale: 1, rotate: 360 }
          : { opacity: 1, scale: 1, rotate: 0 }
      }
      exit={
        animated && !prefersReduced
          ? { opacity: 0, scale: 0.76 }
          : animated
            ? { opacity: 0 }
            : undefined
      }
      transition={
        isSpin
          ? {
              opacity: { duration: MOTION_DURATION.quick },
              scale: SPRING_POP,
              rotate: { duration: MOTION_DURATION.spin, ease: "linear", repeat: Infinity },
            }
          : prefersReduced
            ? { duration: MOTION_DURATION.micro }
            : SPRING_POP
      }
    >
      <Icon size={px} strokeWidth={1.65} className="hc-ico-svg" {...a11yProps} />
    </motion.span>
  );

  const inner = (
    <>
      {animated ? <AnimatePresence mode="wait" initial={false}>{iconNode}</AnimatePresence> : iconNode}
      {children ? <span className="hc-ico-slot">{children}</span> : null}
    </>
  );

  if (onClick) {
    return (
      <motion.button
        type="button"
        onClick={onClick}
        whileTap={prefersReduced ? undefined : { scale: 0.94 }}
        transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_POP}
        className={`hc-ico-btn hc-ico-tone-${tone} hc-ico-size-${size}`}
        aria-label={label || name}
      >
        {inner}
      </motion.button>
    );
  }

  return (
    <span className={`hc-ico-wrap hc-ico-tone-${tone} hc-ico-size-${size}`}>
      {inner}
    </span>
  );
}

export default IconographySet;
