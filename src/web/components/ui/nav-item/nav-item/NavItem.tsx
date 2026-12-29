import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React from "react";
import { motion, useReducedMotion } from "motion/react";
import { MoreHorizontal } from "lucide-react";
import "./NavItem.css";

export interface NavItemProps {
  /** Short navigation label shown below or beside the icon. */
  label: string;
  /** Whether this navigation item is currently active. */
  active?: boolean;
  /** Optional pending count badge displayed cleanly on the item. */
  badgeCount?: number;
  /** Optional shared-element layout ID so the active pill glides across siblings. */
  layoutId?: string;
  /** Layout orientation matching desktop rail or mobile bottom bar. */
  orientation?: "rail" | "horizontal";
  /** Click callback for selecting this destination. */
  onClick?: () => void;
  /** Icon slot (expects a crisp lucide-react icon). */
  icon?: React.ReactNode;
}

const SPRING_PILL = {
  type: "spring" as const,
  stiffness: 380,
  damping: 32,
  mass: 0.9,
};

export function NavItem({
  label,
  active = false,
  badgeCount,
  layoutId = "hc-nav-active-pill",
  orientation = "rail",
  onClick,
  icon,
}: NavItemProps) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      whileTap={prefersReduced ? undefined : { scale: 0.95 }}
      transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_PILL}
      className={[
        "hc-nav-item",
        `hc-nav-item-${orientation}`,
        active ? "is-active" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {active ? (
        <motion.span
          layoutId={layoutId}
          aria-hidden="true"
          className="hc-nav-item-pill"
          transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_PILL}
        />
      ) : null}

      <span className="hc-nav-item-icon" aria-hidden="true">
        {icon ?? <MoreHorizontal size={18} strokeWidth={1.9} />}
      </span>

      <span className="hc-nav-item-label">{label}</span>

      {typeof badgeCount === "number" && badgeCount > 0 ? (
        <span className="hc-nav-item-badge" aria-label={`${badgeCount} pending`}>
          {badgeCount > 99 ? "99+" : badgeCount}
        </span>
      ) : null}
    </motion.button>
  );
}

export default NavItem;
