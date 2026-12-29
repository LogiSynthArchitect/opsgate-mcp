import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Moon, Sun, ShieldCheck } from "lucide-react";
import "./ColorSurfaceTokens.css";

export type SurfaceTheme = "warm_light" | "dark_graphite" | "bold_brand";
export type SurfaceTier = "ground" | "elevated" | "recessed";
export type SurfaceElevation = "flat" | "subtle" | "raised";

export interface ColorSurfaceTokensProps {
  /** Active semantic theme token preset. */
  theme?: SurfaceTheme;
  /** Surface tier role for the root frame. */
  surface?: SurfaceTier;
  /** Optional hairline/shadow elevation depth. */
  elevation?: SurfaceElevation;
  /** Toggle subtle outer hairline guide rails on the ground canvas. */
  showGrid?: boolean;
  /** Optional accessible heading label for the surface frame. */
  title?: string;
  /** Compact padding density for dense operational ledgers. */
  compact?: boolean;
  /** Callback fired when the user flips the theme switch. */
  onThemeChange?: (next: SurfaceTheme) => void;
  /** Compound slot for top bar / theme toggle controls. */
  header?: React.ReactNode;
  /** Compound slot for filter/notice strips on recessed surface. */
  toolbar?: React.ReactNode;
  /** Primary elevated content slot. */
  children?: React.ReactNode;
  /** Optional recessed footer strip slot. */
  footer?: React.ReactNode;
}

const NEXT_THEME: Record<SurfaceTheme, SurfaceTheme> = {
  warm_light: "dark_graphite",
  dark_graphite: "warm_light",
  bold_brand: "dark_graphite",
};

const SPRING_SNAP = {
  type: "spring" as const,
  stiffness: 420,
  damping: 32,
  mass: 0.85,
};

export function ColorSurfaceTokens({
  theme: controlledTheme,
  surface = "ground",
  elevation = "subtle",
  showGrid = true,
  title = "Surface System",
  compact = false,
  onThemeChange,
  header,
  toolbar,
  children,
  footer,
}: ColorSurfaceTokensProps) {
  const prefersReduced = useReducedMotion();
  const [internalTheme, setInternalTheme] = useState<SurfaceTheme>(
    controlledTheme ?? "warm_light"
  );
  const activeTheme = controlledTheme ?? internalTheme;

  useEffect(() => {
    if (controlledTheme) {
      setInternalTheme(controlledTheme);
    }
  }, [controlledTheme]);

  const handleToggle = useCallback(() => {
    const next = NEXT_THEME[activeTheme];
    if (!controlledTheme) {
      setInternalTheme(next);
    }
    onThemeChange?.(next);
  }, [activeTheme, controlledTheme, onThemeChange]);

  const isDark = activeTheme === "dark_graphite";

  return (
    <motion.section
      layout={false}
      transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { duration: MOTION_DURATION.base, ease: [0.22, 1, 0.36, 1] }}
      className={[
        "hc-cst-root",
        `hc-cst-tier-${surface}`,
        `hc-cst-elev-${elevation}`,
        showGrid ? "hc-cst-grid" : "",
        compact ? "hc-cst-compact" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      data-theme={activeTheme}
      aria-label={title}
    >
      <header className="hc-cst-header">
        {header ?? (
          <div className="hc-cst-header-default">
            <div className="hc-cst-title-row">
              <span className="hc-cst-brand-dot" aria-hidden="true">
                <ShieldCheck size={14} strokeWidth={2.2} />
              </span>
              <span className="hc-cst-title">{title}</span>
            </div>
            <motion.button
              type="button"
              className="hc-cst-theme-btn"
              onClick={handleToggle}
              aria-label={`Switch to ${isDark ? "light" : "dark"} theme`}
              aria-pressed={isDark}
              whileTap={prefersReduced ? undefined : { scale: 0.96 }}
              transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_SNAP}
            >
              <span className="hc-cst-theme-icon" aria-hidden="true">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={isDark ? "sun" : "moon"}
                    className="hc-cst-theme-glyph"
                    initial={prefersReduced ? { opacity: 0 } : { opacity: 0, rotate: -60, scale: 0.78 }}
                    animate={prefersReduced ? { opacity: 1 } : { opacity: 1, rotate: 0, scale: 1 }}
                    exit={prefersReduced ? { opacity: 0 } : { opacity: 0, rotate: 60, scale: 0.78 }}
                    transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_SNAP}
                  >
                    {isDark ? <Sun size={14} strokeWidth={2} /> : <Moon size={14} strokeWidth={2} />}
                  </motion.span>
                </AnimatePresence>
              </span>
              <span>{isDark ? "Light" : "Dark"}</span>
            </motion.button>
          </div>
        )}
      </header>

      {toolbar ? <div className="hc-cst-toolbar">{toolbar}</div> : null}

      <div className="hc-cst-canvas">
        <motion.div
          key={activeTheme}
          className="hc-cst-card"
          initial={prefersReduced ? { opacity: 0.96 } : { opacity: 0.92, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { duration: MOTION_DURATION.base, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </div>

      {footer ? <footer className="hc-cst-footer">{footer}</footer> : null}
    </motion.section>
  );
}

export default ColorSurfaceTokens;
