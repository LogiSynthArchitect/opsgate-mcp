import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useId, useRef } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import "./DataDisplayCard.css";

export type CardTone = "brand" | "success" | "warning" | "danger" | "muted";

export interface DataCardSegment {
  id: string;
  label: string;
  /** Relative share (percentages or raw counts; widths are normalized). */
  value: number;
  tone?: CardTone;
}

export interface DataDisplayCardProps {
  /** Quiet uppercase/short descriptor above the headline value. */
  label: string;
  /** Primary scannable value (formatted number, balance, count, or record title). */
  value: string;
  /** Optional secondary context line below the primary value. */
  subtitle?: string;
  /** Optional status pill text rendered inside the inset footer bar (or beside the label). */
  badge?: string;
  /** Semantic tone for the status badge. */
  badgeTone?: CardTone;
  /** Optional segmented distribution bar with legend dots. */
  segments?: DataCardSegment[];
  /** Optional label for the built-in pill action button. */
  actionLabel?: string;
  /** Callback fired when the built-in pill action button is clicked. */
  onAction?: () => void;
  /** Optional custom action node slot (replaces built-in button when provided). */
  action?: React.ReactNode;
  /** Optional inset tonal footer bar content (left note / right summary). */
  footer?: React.ReactNode;
  /** Optional body slot for custom key-value rows or compact details. */
  children?: React.ReactNode;
}

const TONE_CLASS: Record<CardTone, string> = {
  brand: "tone-brand",
  success: "tone-success",
  warning: "tone-warning",
  danger: "tone-danger",
  muted: "tone-muted",
};

export function DataDisplayCard({
  label,
  value,
  subtitle,
  badge,
  badgeTone = "success",
  segments = [],
  actionLabel,
  onAction,
  action,
  footer,
  children,
}: DataDisplayCardProps) {
  const prefersReduced = useReducedMotion();
  const titleId = useId();
  const cardRef = useRef<HTMLElement>(null);

  const safeSegments = segments.filter((seg) => Number.isFinite(seg.value) && seg.value > 0);
  const total = safeSegments.reduce((sum, seg) => sum + seg.value, 0);

  const handlePointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const el = cardRef.current;
    if (!el || event.pointerType !== "mouse" || prefersReduced) return;
    const rect = el.getBoundingClientRect();
    const x = Math.round(event.clientX - rect.left);
    const y = Math.round(event.clientY - rect.top);
    el.style.setProperty("--hc-dc-spot-x", `${x}px`);
    el.style.setProperty("--hc-dc-spot-y", `${y}px`);
    el.dataset.glow = "on";
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.dataset.glow = "off";
  };

  return (
    <motion.article
      ref={cardRef}
      className="hc-dc-card"
      aria-labelledby={titleId}
      data-glow="off"
      initial={prefersReduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { duration: MOTION_DURATION.medium, ease: [0.22, 1, 0.36, 1] }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="hc-dc-dot-base" aria-hidden="true" />
      <div className="hc-dc-dot-glow" aria-hidden="true" />
      <div className="hc-dc-wash-glow" aria-hidden="true" />

      <div className="hc-dc-inner">
        <div className="hc-dc-head">
          <div className="hc-dc-heading-group">
            <span className="hc-dc-label">{label}</span>
            <h2 id={titleId} className="hc-dc-value">
              {value}
            </h2>
            {subtitle ? <p className="hc-dc-subtitle">{subtitle}</p> : null}
          </div>

          {action ? (
            <div className="hc-dc-action-slot">{action}</div>
          ) : actionLabel ? (
            <motion.button
              type="button"
              className="hc-dc-action-btn"
              whileTap={prefersReduced ? undefined : { scale: 0.96 }}
              transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { type: "spring", stiffness: 420, damping: 30 }}
              onClick={onAction}
            >
              <span>{actionLabel}</span>
              <ArrowUpRight size={15} strokeWidth={2.2} aria-hidden="true" />
            </motion.button>
          ) : null}
        </div>

        {safeSegments.length > 0 && total > 0 ? (
          <div className="hc-dc-meter" role="group" aria-label={`${label} breakdown`}>
            <div className="hc-dc-track" aria-hidden="true">
              {safeSegments.map((seg, idx) => {
                const tone = seg.tone ?? "brand";
                const pct = (seg.value / total) * 100;
                return (
                  <motion.span
                    key={seg.id}
                    className={`hc-dc-seg ${TONE_CLASS[tone]}`}
                    style={{ width: `${pct}%`, transformOrigin: "left center" }}
                    initial={prefersReduced ? false : { scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={
                      prefersReduced
                        ? { duration: MOTION_DURATION.micro }
                        : { duration: MOTION_DURATION.deliberate, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }
                    }
                  />
                );
              })}
            </div>
            <ul className="hc-dc-legend">
              {safeSegments.map((seg) => {
                const tone = seg.tone ?? "brand";
                return (
                  <li key={seg.id} className="hc-dc-legend-item">
                    <span className={`hc-dc-dot ${TONE_CLASS[tone]}`} aria-hidden="true" />
                    <span className="hc-dc-legend-text">{seg.label}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {children ? <div className="hc-dc-body">{children}</div> : null}

        {footer || badge ? (
          <div className="hc-dc-footer">
            <div className="hc-dc-footer-left">
              {badge ? (
                <span className={`hc-dc-badge ${TONE_CLASS[badgeTone]}`}>{badge}</span>
              ) : null}
            </div>
            {footer ? <div className="hc-dc-footer-right">{footer}</div> : null}
          </div>
        ) : null}
      </div>
    </motion.article>
  );
}
