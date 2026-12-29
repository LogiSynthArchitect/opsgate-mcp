import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useEffect, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { AlertCircle, CheckCircle2, Loader2, RotateCcw, X } from "lucide-react";
import "./DetailDrawerModal.css";

export type DetailDrawerVariant = "side_drawer" | "modal_dialog" | "mobile_sheet";
export type DetailDrawerSize = "sm" | "md" | "lg";

export interface DetailDrawerModalProps {
  /** Controls visibility of the drawer or modal. */
  open: boolean;
  /** Short clear title shown in the sticky header. */
  title: string;
  /** Layout mode: right side drawer, centered modal, or mobile bottom sheet. */
  variant?: DetailDrawerVariant;
  /** Width preset for drawer or modal layouts. */
  size?: DetailDrawerSize;
  /** Allows closing via Escape, backdrop click, drag, or close button. */
  dismissible?: boolean;
  /** Displays pulsing skeleton layout blocks while record details load. */
  loading?: boolean;
  /** Inline error message shown inside the drawer body with optional retry. */
  error?: string;
  /** Optional calm confirmation or status banner placed below the header. */
  notice?: string;
  /** Fired when the user closes or dismisses the drawer. */
  onClose: () => void;
  /** Optional callback to dismiss just the inline notice banner. */
  onDismissNotice?: () => void;
  /** Optional retry callback displayed when error is present. */
  onRetry?: () => void;
  /** Optional custom header metadata/controls slot. */
  header?: React.ReactNode;
  /** Scrollable structured detail content slot. */
  body?: React.ReactNode;
  /** Sticky bottom action footer slot. */
  footer?: React.ReactNode;
}

const SHEET_SPRING = {
  type: "spring" as const,
  stiffness: 420,
  damping: 36,
  mass: 0.82,
};

const EXIT_TRANSITION = {
  duration: MOTION_DURATION.base,
  ease: [0.4, 0, 1, 1] as const,
};

/** Optional helper to stagger individual detail sections inside `body`. */
export function DetailDrawerSection({
  index = 0,
  children,
}: {
  index?: number;
  children: React.ReactNode;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReduced
          ? { duration: MOTION_DURATION.instant }
          : { duration: MOTION_DURATION.smooth, delay: 0.05 + index * 0.04, ease: [0.22, 1, 0.36, 1] }
      }
    >
      {children}
    </motion.div>
  );
}

export function DetailDrawerModal({
  open,
  title,
  variant = "side_drawer",
  size = "md",
  dismissible = true,
  loading = false,
  error,
  notice,
  onClose,
  onDismissNotice,
  onRetry,
  header,
  body,
  footer,
}: DetailDrawerModalProps) {
  const prefersReduced = useReducedMotion();
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(max-width: 560px)");
    const sync = () => setIsCompact(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const effectiveMode: DetailDrawerVariant =
    variant === "side_drawer" && isCompact ? "mobile_sheet" : variant;
  const isSheet = effectiveMode === "mobile_sheet";

  const dragY = useMotionValue(0);
  const dragScrim = useTransform(dragY, [0, 260], [1, 0.15]);

  const initialTransform =
    effectiveMode === "side_drawer"
      ? { opacity: 0, x: 96 }
      : isSheet
        ? { opacity: 0, y: 120 }
        : { opacity: 0, scale: 0.94, y: 18 };

  const exitTransform =
    effectiveMode === "side_drawer"
      ? { opacity: 0, x: 84 }
      : isSheet
        ? { opacity: 0, y: 110 }
        : { opacity: 0, scale: 0.96, y: 12 };

  const contentKey = loading ? "loading" : error ? "error" : body ? "body" : "empty";

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && dismissible) onClose();
      }}
    >
      <Dialog.Portal keepMounted>
        <AnimatePresence>
          {open ? (
            <React.Fragment key="hc-ddm-layer">
              <Dialog.Backdrop
                render={
                  <motion.div
                    className="hc-ddm-backdrop"
                    style={isSheet ? { opacity: dragScrim } : undefined}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{
                      duration: prefersReduced ? 0.06 : 0.22,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                  />
                }
              />

              <Dialog.Viewport className={`hc-ddm-viewport is-${variant}`}>
                <Dialog.Popup
                  className={`hc-ddm-panel is-${variant} is-size-${size}`}
                  render={
                    <motion.div
                      initial={prefersReduced ? { opacity: 0 } : initialTransform}
                      animate={
                        prefersReduced
                          ? { opacity: 1 }
                          : { opacity: 1, x: 0, y: 0, scale: 1 }
                      }
                      exit={prefersReduced ? { opacity: 0 } : exitTransform}
                      transition={
                        prefersReduced
                          ? { duration: MOTION_DURATION.micro }
                          : SHEET_SPRING
                      }
                      style={isSheet ? { y: dragY } : undefined}
                      drag={isSheet && dismissible && !prefersReduced ? "y" : false}
                      dragConstraints={{ top: 0, bottom: 0 }}
                      dragElastic={{ top: 0.06, bottom: 0.52 }}
                      onDragEnd={(_e, info) => {
                        if (info.offset.y > 90 || info.velocity.y > 500) {
                          dragY.set(0);
                          onClose();
                        } else {
                          dragY.set(0);
                        }
                      }}
                    />
                  }
                >
                  {isSheet ? (
                    <div className="hc-ddm-grabber-wrap" aria-hidden="true">
                      <span className="hc-ddm-grabber" />
                    </div>
                  ) : null}

                  <header className="hc-ddm-header">
                    <div className="hc-ddm-header-copy">
                      <Dialog.Title className="hc-ddm-title">{title}</Dialog.Title>
                      {header ? (
                        <div className="hc-ddm-header-slot">{header}</div>
                      ) : null}
                    </div>
                    {dismissible ? (
                      <Dialog.Close
                        render={
                          <motion.button
                            type="button"
                            className="hc-ddm-close"
                            aria-label="Close panel"
                            whileHover={prefersReduced ? undefined : { scale: 1.06 }}
                            whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                            transition={{ duration: MOTION_DURATION.snappy }}
                          />
                        }
                      >
                        <X size={18} strokeWidth={1.9} aria-hidden="true" />
                      </Dialog.Close>
                    ) : null}
                  </header>

                  <div className="hc-ddm-body">
                    <AnimatePresence initial={false}>
                      {notice && !loading && !error ? (
                        <motion.div
                          key="hc-ddm-notice"
                          className="hc-ddm-notice"
                          role="status"
                          initial={
                            prefersReduced
                              ? { opacity: 0 }
                              : { opacity: 0, y: -8, scale: 0.985 }
                          }
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={
                            prefersReduced
                              ? { opacity: 0 }
                              : { opacity: 0, y: -6, scale: 0.98 }
                          }
                          transition={
                            prefersReduced ? { duration: MOTION_DURATION.instant } : EXIT_TRANSITION
                          }
                        >
                          <CheckCircle2
                            size={16}
                            strokeWidth={2}
                            className="hc-ddm-notice-icon"
                            aria-hidden="true"
                          />
                          <span className="hc-ddm-notice-text">{notice}</span>
                          {onDismissNotice ? (
                            <motion.button
                              type="button"
                              className="hc-ddm-notice-dismiss"
                              aria-label="Dismiss notice"
                              onClick={onDismissNotice}
                              whileTap={prefersReduced ? undefined : { scale: 0.88 }}
                            >
                              <X size={14} strokeWidth={2} aria-hidden="true" />
                            </motion.button>
                          ) : null}
                        </motion.div>
                      ) : null}
                    </AnimatePresence>

                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={contentKey}
                        className="hc-ddm-content"
                        initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                        transition={{
                          duration: prefersReduced ? 0.06 : 0.2,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      >
                        {loading ? (
                          <div className="hc-ddm-loading" aria-busy="true" aria-live="polite">
                            <div className="hc-ddm-loading-row">
                              <Loader2 size={16} className="hc-ddm-spin" aria-hidden="true" />
                              <span>Loading record details</span>
                            </div>
                            <div className="hc-ddm-skeleton is-title" />
                            <div className="hc-ddm-skeleton-grid">
                              <div className="hc-ddm-skeleton" />
                              <div className="hc-ddm-skeleton" />
                            </div>
                            <div className="hc-ddm-skeleton is-wide" />
                            <div className="hc-ddm-skeleton is-tall" />
                          </div>
                        ) : error ? (
                          <div className="hc-ddm-error" role="alert">
                            <AlertCircle
                              size={18}
                              strokeWidth={2}
                              className="hc-ddm-error-icon"
                              aria-hidden="true"
                            />
                            <div className="hc-ddm-error-copy">
                              <strong>Unable to load details</strong>
                              <p>{error}</p>
                              {onRetry ? (
                                <motion.button
                                  type="button"
                                  className="hc-ddm-retry-btn"
                                  onClick={onRetry}
                                  whileHover={prefersReduced ? undefined : { scale: 1.02 }}
                                  whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                                >
                                  <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
                                  <span>Retry</span>
                                </motion.button>
                              ) : null}
                            </div>
                          </div>
                        ) : body ? (
                          body
                        ) : (
                          <p className="hc-ddm-empty">No record selected.</p>
                        )}
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  {footer ? (
                    <motion.footer
                      className="hc-ddm-footer"
                      initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={
                        prefersReduced
                          ? { duration: MOTION_DURATION.instant }
                          : { duration: MOTION_DURATION.smooth, delay: 0.08, ease: [0.22, 1, 0.36, 1] }
                      }
                    >
                      {footer}
                    </motion.footer>
                  ) : null}
                </Dialog.Popup>
              </Dialog.Viewport>
            </React.Fragment>
          ) : null}
        </AnimatePresence>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
