import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ShieldCheck } from "lucide-react";
import "./OpsSidebarShell.css";

export interface OpsNavDestination {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: string;
}

export interface OpsSidebarShellProps {
  /** Workspace or product name shown at top of the sidebar rail. */
  workspaceName: string;
  /** Optional custom brand logo mark rendered in the top-left workspace slot. */
  workspaceLogo?: React.ReactNode;
  /** Optional short badge next to workspace name (e.g., Sandbox, Trial). */
  workspaceBadge?: string;
  /** Canonical operational screen destinations (4–8 links). */
  items: OpsNavDestination[];
  /** Currently active route ID. */
  activeId: string;
  /** Short page label shown in the top utility strip. */
  pageTitle?: string;
  /** Fired when user selects a destination. */
  onNavigate: (id: string) => void;
  /** Optional top utility actions slot (e.g., docs link, feedback, avatar). */
  utilityActions?: React.ReactNode;
  /** Optional bottom sidebar slot (e.g., posture summary or switch control). */
  sidebarFooter?: React.ReactNode;
  /** Main active screen canvas. */
  children?: React.ReactNode;
}

const PILL_SPRING = {
  type: "spring" as const,
  stiffness: 460,
  damping: 34,
  mass: 0.78,
};

export function OpsSidebarShell({
  workspaceName,
  workspaceLogo,
  workspaceBadge,
  items,
  activeId,
  pageTitle,
  onNavigate,
  utilityActions,
  sidebarFooter,
  children,
}: OpsSidebarShellProps) {
  const prefersReduced = useReducedMotion();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const currentTitle =
    pageTitle ?? items.find((i) => i.id === activeId)?.label ?? "";

  return (
    <div className="hc-oss">
      <a href="#hc-oss-main" className="hc-oss-skip">
        Skip to content
      </a>

      <aside className="hc-oss-sidebar" aria-label="Primary navigation">
        <div className="hc-oss-workspace">
          {workspaceLogo ? (
            <motion.span
              aria-hidden="true"
              style={{ display: "inline-flex", flex: "none" }}
              whileHover={prefersReduced ? undefined : { scale: 1.08, rotate: -3 }}
              transition={{ type: "spring", stiffness: 500, damping: 24 }}
            >
              {workspaceLogo}
            </motion.span>
          ) : (
            <motion.span
              className="hc-oss-logo"
              aria-hidden="true"
              whileHover={prefersReduced ? undefined : { scale: 1.08, rotate: -3 }}
              transition={{ type: "spring", stiffness: 500, damping: 24 }}
            >
              <ShieldCheck size={16} strokeWidth={2.2} />
            </motion.span>
          )}
          <span className="hc-oss-ws-name">{workspaceName}</span>
          {workspaceBadge ? (
            <span className="hc-oss-ws-badge">{workspaceBadge}</span>
          ) : null}
        </div>

        <nav
          className="hc-oss-nav"
          onMouseLeave={() => setHoveredId(null)}
        >
          {items.map((item) => {
            const active = item.id === activeId;
            const hovered = hoveredId === item.id && !active;
            return (
              <motion.button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                className={`hc-oss-link${active ? " is-active" : ""}`}
                onMouseEnter={() => setHoveredId(item.id)}
                onClick={() => onNavigate(item.id)}
                whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                transition={{ duration: MOTION_DURATION.snappy }}
              >
                {hovered ? (
                  <motion.span
                    layoutId="hc-oss-hover-pill"
                    className="hc-oss-hover-bg"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={prefersReduced ? { duration: MOTION_DURATION.instant } : PILL_SPRING}
                  />
                ) : null}
                {active ? (
                  <motion.span
                    layoutId="hc-oss-active-pill"
                    className="hc-oss-active-bg"
                    transition={prefersReduced ? { duration: MOTION_DURATION.instant } : PILL_SPRING}
                  />
                ) : null}
                <motion.span
                  className="hc-oss-link-icon"
                  animate={
                    prefersReduced
                      ? undefined
                      : active
                        ? { scale: [1, 1.18, 1] }
                        : { scale: 1 }
                  }
                  transition={{ duration: MOTION_DURATION.slow, ease: [0.22, 1, 0.36, 1] }}
                >
                  {item.icon}
                </motion.span>
                <span className="hc-oss-link-label">{item.label}</span>
                {item.badge ? (
                  <motion.span
                    key={`${item.id}-${item.badge}`}
                    className="hc-oss-link-badge"
                    initial={prefersReduced ? false : { scale: 0.75, opacity: 0.6 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 520, damping: 24 }}
                  >
                    {item.badge}
                  </motion.span>
                ) : null}
              </motion.button>
            );
          })}
        </nav>

        {sidebarFooter ? (
          <div className="hc-oss-sidebar-footer">{sidebarFooter}</div>
        ) : null}
      </aside>

      <div className="hc-oss-right">
        <header className="hc-oss-topbar">
          <div className="hc-oss-topbar-lead">
            {workspaceLogo ? (
              <span className="hc-oss-mob-brand" aria-hidden="true">
                {workspaceLogo}
              </span>
            ) : null}
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={currentTitle}
                className="hc-oss-page-title"
                initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -5 }}
                transition={{ duration: prefersReduced ? 0.05 : 0.16, ease: [0.22, 1, 0.36, 1] }}
              >
                {currentTitle}
              </motion.span>
            </AnimatePresence>
          </div>
          {utilityActions ? (
            <div className="hc-oss-utilities">{utilityActions}</div>
          ) : null}
        </header>

        <main id="hc-oss-main" className="hc-oss-main">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeId}
              className="hc-oss-route-stage"
              initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: prefersReduced ? 0.06 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <nav className="hc-oss-mobile-nav" aria-label="Mobile navigation">
        {items.slice(0, 4).map((item) => {
          const active = item.id === activeId;
          return (
            <motion.button
              key={item.id}
              type="button"
              aria-current={active ? "page" : undefined}
              className={`hc-oss-mob-btn${active ? " is-active" : ""}`}
              onClick={() => onNavigate(item.id)}
              whileTap={prefersReduced ? undefined : { scale: 0.92 }}
              transition={{ duration: MOTION_DURATION.snappy }}
            >
              {active ? (
                <motion.span
                  layoutId="hc-oss-mob-pill"
                  className="hc-oss-mob-pill"
                  transition={prefersReduced ? { duration: MOTION_DURATION.instant } : PILL_SPRING}
                />
              ) : null}
              <motion.span
                className="hc-oss-mob-icon"
                animate={
                  prefersReduced
                    ? undefined
                    : active
                      ? { scale: [1, 1.2, 1], y: -1 }
                      : { scale: 1, y: 0 }
                }
                transition={{ duration: MOTION_DURATION.moderate }}
              >
                {item.icon}
              </motion.span>
              <span className="hc-oss-mob-label">{item.label}</span>
            </motion.button>
          );
        })}
      </nav>
    </div>
  );
}
