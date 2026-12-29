import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useId } from "react";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
} from "motion/react";
import "./MotionPrimitives.css";

export type MotionPreset = "fade" | "slide" | "scale" | "spring" | "reduced_motion";
export type MotionDuration = "fast" | "base" | "settle";

export interface MotionPrimitivesProps {
  /** Operational GPU-only transition preset (transform and opacity only). */
  preset?: MotionPreset;
  /** Semantic duration step bound to DTCG motion tokens. */
  duration?: MotionDuration;
  /** Toggle visibility/active transition state. */
  active?: boolean;
  /** Optional stagger index (each step adds 35ms, capped cleanly). */
  staggerIndex?: number;
  /** Force reduced-motion crossfade fallback regardless of OS preference. */
  reducedMotionFallback?: boolean;
  /** Optional accessible label for the transition region. */
  label?: string;
  /** Content rendered inside the compositor-only motion wrapper. */
  children?: React.ReactNode;
}

const DURATION_S: Record<MotionDuration, number> = {
  fast: 0.12,
  base: 0.16,
  settle: 0.22,
};

const EASE_OPERATIONAL = [0.2, 0.8, 0.2, 1] as const;

const SPRING_OPERATIONAL = {
  type: "spring" as const,
  stiffness: 380,
  damping: 30,
  mass: 0.9,
};

function getHiddenState(preset: MotionPreset) {
  switch (preset) {
    case "fade":
    case "reduced_motion":
      return { opacity: 0, y: 0, scale: 1 };
    case "scale":
      return { opacity: 0, y: 2, scale: 0.985 };
    case "spring":
      return { opacity: 0, y: 8, scale: 0.99 };
    case "slide":
    default:
      return { opacity: 0, y: 6, scale: 1 };
  }
}

export function MotionPrimitives({
  preset = "slide",
  duration = "base",
  active = true,
  staggerIndex = 0,
  reducedMotionFallback = false,
  label,
  children,
}: MotionPrimitivesProps) {
  const osReduced = useReducedMotion();
  const isReduced = Boolean(reducedMotionFallback || osReduced);
  const effectivePreset: MotionPreset = isReduced ? "reduced_motion" : preset;
  const clampedDelay = isReduced ? 0 : Math.min(Math.max(staggerIndex, 0), 8) * 0.035;
  const transition = isReduced
    ? { duration: MOTION_DURATION.micro }
    : effectivePreset === "spring"
      ? { ...SPRING_OPERATIONAL, delay: clampedDelay }
      : { duration: DURATION_S[duration], ease: EASE_OPERATIONAL, delay: clampedDelay };

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        className={[
          "hc-mp-root",
          `hc-mp-preset-${effectivePreset}`,
          `hc-mp-dur-${duration}`,
          active ? "is-active" : "is-exit",
          isReduced ? "is-reduced" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        data-motion-preset={effectivePreset}
        data-state={active ? "active" : "resting"}
        aria-label={label}
        initial={getHiddenState(effectivePreset)}
        animate={active ? { opacity: 1, y: 0, scale: 1 } : getHiddenState(effectivePreset)}
        transition={transition}
      >
        {children}
      </motion.div>
    </MotionConfig>
  );
}

export interface MotionTabItem {
  id: string;
  label: string;
}

export interface MotionPillTabsProps {
  items: MotionTabItem[];
  value: string;
  onChange: (id: string) => void;
  reducedMotionFallback?: boolean;
  label?: string;
}

/** Segmented pill tab bar powered by motion/react shared-element layoutId spring thumb. */
export function MotionPillTabs({
  items,
  value,
  onChange,
  reducedMotionFallback = false,
  label = "Workspace views",
}: MotionPillTabsProps) {
  const groupId = useId();
  const osReduced = useReducedMotion();
  const isReduced = Boolean(reducedMotionFallback || osReduced);

  return (
    <div
      className={["hc-mp-tabs", isReduced ? "is-reduced" : ""].filter(Boolean).join(" ")}
      role="tablist"
      aria-label={label}
    >
      {items.map((item) => {
        const selected = item.id === value;
        return (
          <motion.button
            key={item.id}
            id={`${groupId}-${item.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            whileTap={isReduced ? undefined : { scale: 0.96 }}
            transition={isReduced ? { duration: MOTION_DURATION.micro } : SPRING_OPERATIONAL}
            className={["hc-mp-tab", selected ? "is-selected" : ""].filter(Boolean).join(" ")}
            onClick={() => onChange(item.id)}
          >
            <AnimatePresence initial={false}>
              {selected ? (
                <motion.span
                  layoutId={`hc-mp-thumb-${groupId}`}
                  className="hc-mp-tab-thumb"
                  aria-hidden="true"
                  transition={isReduced ? { duration: MOTION_DURATION.micro } : SPRING_OPERATIONAL}
                />
              ) : null}
            </AnimatePresence>
            <span className="hc-mp-tab-label">{item.label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}

export default MotionPrimitives;
