import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import "./LayoutGridSystem.css";

export type LayoutVariant = "split" | "grid" | "stack" | "cluster" | "container";
export type LayoutGap = "xs" | "sm" | "md" | "lg" | "xl";
export type LayoutAlign = "start" | "center" | "end" | "stretch";

export interface LayoutGridSystemProps {
  /** Structural layout mode (defaults to 2:1 asymmetric split). */
  variant?: LayoutVariant;
  /** Semantic spacing step between items. */
  gap?: LayoutGap;
  /** Column count for grid mode (2, 3, or 4). */
  columns?: 2 | 3 | 4;
  /** Cross-axis alignment inside stack, cluster, or split layouts. */
  align?: LayoutAlign;
  /** Collapse multi-column splits and grids into a single column on narrow screens. */
  responsive?: boolean;
  /** Toggle subtle outer hairline container rails. */
  rails?: boolean;
  /** Optional accessible landmark label. */
  label?: string;
  /** Optional compound header slot placed above the grid with clean breathing room. */
  header?: React.ReactNode;
  /** Optional compound toolbar slot for filter pills above the grid. */
  toolbar?: React.ReactNode;
  /** Primary wide column slot when variant="split". */
  primary?: React.ReactNode;
  /** Secondary narrow column slot when variant="split". */
  secondary?: React.ReactNode;
  /** Default children slot for grid, stack, cluster, and container modes. */
  children?: React.ReactNode;
}

const SPRING_REFLOW = {
  type: "spring" as const,
  stiffness: 340,
  damping: 32,
  mass: 0.9,
};

export function LayoutGridSystem({
  variant = "split",
  gap = "md",
  columns = 3,
  align = "stretch",
  responsive = true,
  rails = true,
  label = "Layout workspace",
  header,
  toolbar,
  primary,
  secondary,
  children,
}: LayoutGridSystemProps) {
  const prefersReduced = useReducedMotion();

  return (
    <LayoutGroup>
      <section
        className={[
          "hc-lgs-frame",
          rails ? "hc-lgs-rails" : "",
          responsive ? "hc-lgs-responsive" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-label={label}
      >
        {header ? <div className="hc-lgs-header">{header}</div> : null}
        {toolbar ? <div className="hc-lgs-toolbar">{toolbar}</div> : null}

        <motion.div
          layout={!prefersReduced}
          transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_REFLOW}
          className={[
            "hc-lgs-body",
            `hc-lgs-${variant}`,
            `hc-lgs-gap-${gap}`,
            `hc-lgs-align-${align}`,
            variant === "grid" ? `hc-lgs-cols-${columns}` : "",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {variant === "split" ? (
            <>
              <motion.div
                layout={!prefersReduced}
                transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_REFLOW}
                className="hc-lgs-primary"
              >
                {primary ?? children}
              </motion.div>
              {secondary ? (
                <motion.aside
                  layout={!prefersReduced}
                  transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_REFLOW}
                  className="hc-lgs-secondary"
                >
                  {secondary}
                </motion.aside>
              ) : null}
            </>
          ) : (
            children
          )}
        </motion.div>
      </section>
    </LayoutGroup>
  );
}

export interface LayoutGridItemProps {
  /** Card title aligned at top-left. */
  title?: string;
  /** Optional subtle expand affordance link/button. */
  onExpand?: () => void;
  /** Card content. */
  children?: React.ReactNode;
}

/** Motion-aware hairline card item that springs smoothly during grid reflows. */
export function LayoutGridItem({ title, onExpand, children }: LayoutGridItemProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.article
      layout={!prefersReduced}
      initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
      transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_REFLOW}
      className="hc-lgs-item"
    >
      {title || onExpand ? (
        <div className="hc-lgs-item-head">
          {title ? <h3 className="hc-lgs-item-title">{title}</h3> : <span />}
          {onExpand ? (
            <button
              type="button"
              className="hc-lgs-item-expand"
              onClick={onExpand}
              aria-label={`Open ${title ?? "panel"}`}
            >
              <ArrowUpRight size={15} strokeWidth={1.85} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
      {children}
    </motion.article>
  );
}

export default LayoutGridSystem;
