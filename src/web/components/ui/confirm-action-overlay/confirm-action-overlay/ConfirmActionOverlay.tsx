import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useState } from "react";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertCircle, Check, Loader2, X } from "lucide-react";
import "./ConfirmActionOverlay.css";

const DIALOG_SPRING = { type: "spring" as const, stiffness: 420, damping: 30, mass: 0.9 };
const BADGE_SPRING = { type: "spring" as const, stiffness: 520, damping: 26 };

export type ConfirmActionVariant =
  | "destructive"
  | "gated_approval"
  | "irreversible_typed_confirm";

export interface ConfirmActionOverlayProps {
  /** Controls modal visibility. */
  open: boolean;
  /** Short clear dialog title. */
  title: string;
  /** Plain consequence summary shown inside the warning callout. */
  consequence: string;
  /** Label for the primary confirm/reject button. */
  confirmLabel: string;
  /** Visual variant controlling tone and typed-confirm safeguard. */
  variant?: ConfirmActionVariant;
  /** Locks actions and shows spinner while mutation settles. */
  loading?: boolean;
  /** Optional inline API error message (409/410/422). */
  error?: string;
  /** Optional exact string the operator must type to unlock confirmation. */
  requireTypedText?: string;
  /** Optional prompt label above the typed/reason input. */
  inputPrompt?: string;
  /** Fired when confirmed. */
  onConfirm: (evidence?: string) => void;
  /** Fired when cancelled or closed. */
  onCancel: () => void;
  /** Optional summary metadata slot inside the warning callout. */
  summary?: React.ReactNode;
  /** Optional custom evidence/reason input slot. */
  evidenceInput?: React.ReactNode;
  /** Optional custom footer actions slot. */
  actions?: React.ReactNode;
}

export function ConfirmActionOverlay({
  open,
  title,
  consequence,
  confirmLabel,
  variant = "destructive",
  loading = false,
  error,
  requireTypedText,
  inputPrompt,
  onConfirm,
  onCancel,
  summary,
  evidenceInput,
  actions,
}: ConfirmActionOverlayProps) {
  const prefersReduced = useReducedMotion();
  const [typed, setTyped] = useState("");
  const needsMatch =
    variant === "irreversible_typed_confirm" && Boolean(requireTypedText);
  const canConfirm = !loading && (!needsMatch || typed.trim() === requireTypedText);
  const isDanger = variant !== "gated_approval";

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !loading) onCancel();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Backdrop
          className="hc-cao-backdrop"
          render={
            <motion.div
              initial={prefersReduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { duration: MOTION_DURATION.base, ease: [0.22, 1, 0.36, 1] }}
            />
          }
        />
        <AlertDialog.Viewport className="hc-cao-viewport">
          <AlertDialog.Popup
            className="hc-cao-dialog"
            render={
              <motion.div
                initial={prefersReduced ? false : { opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={prefersReduced ? { duration: MOTION_DURATION.micro } : DIALOG_SPRING}
              />
            }
          >
            <div className="hc-cao-head">
              <AlertDialog.Title className="hc-cao-title">{title}</AlertDialog.Title>
              <AlertDialog.Close
                className="hc-cao-close"
                aria-label="Close dialog"
                disabled={loading}
              >
                <X size={18} strokeWidth={1.9} aria-hidden="true" />
              </AlertDialog.Close>
            </div>

            <motion.div
              className={`hc-cao-callout${isDanger ? " is-danger" : " is-warn"}`}
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                prefersReduced
                  ? { duration: MOTION_DURATION.micro }
                  : { ...DIALOG_SPRING, delay: 0.05 }
              }
            >
              <motion.span
                className="hc-cao-callout-icon"
                aria-hidden="true"
                initial={prefersReduced ? false : { scale: 0.72, rotate: -10 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={
                  prefersReduced
                    ? { duration: MOTION_DURATION.micro }
                    : { ...BADGE_SPRING, delay: 0.09 }
                }
                style={{ display: "inline-flex" }}
              >
                <AlertCircle size={18} strokeWidth={2} />
              </motion.span>
              <div className="hc-cao-callout-copy">
                <strong className="hc-cao-callout-title">
                  {isDanger ? "Warning" : "Approval required"}
                </strong>
                <AlertDialog.Description className="hc-cao-callout-desc">
                  {consequence}
                </AlertDialog.Description>
                {summary ? <div className="hc-cao-summary">{summary}</div> : null}
              </div>
            </motion.div>

            {evidenceInput ? (
              <div className="hc-cao-input-wrap">{evidenceInput}</div>
            ) : inputPrompt || needsMatch ? (
              <div className="hc-cao-input-wrap">
                <label className="hc-cao-prompt" htmlFor="hc-cao-confirm-input">
                  {inputPrompt ??
                    `Please confirm by typing "${requireTypedText}" below:`}
                </label>
                <input
                  id="hc-cao-confirm-input"
                  className="hc-cao-input"
                  type="text"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  placeholder={requireTypedText ?? "Add a short reason"}
                  disabled={loading}
                />
              </div>
            ) : null}

            <AnimatePresence initial={false}>
              {error ? (
                <motion.p
                  key={error}
                  className="hc-cao-error"
                  role="alert"
                  initial={prefersReduced ? false : { opacity: 0, x: -6, y: 2 }}
                  animate={
                    prefersReduced
                      ? { opacity: 1 }
                      : { opacity: 1, x: [0, -4, 4, -2, 0], y: 0 }
                  }
                  exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                  transition={
                    prefersReduced
                      ? { duration: MOTION_DURATION.micro }
                      : { duration: MOTION_DURATION.slow, ease: [0.22, 1, 0.36, 1] }
                  }
                >
                  {error}
                </motion.p>
              ) : null}
            </AnimatePresence>

            <div className="hc-cao-footer">
              {actions ?? (
                <>
                  <AlertDialog.Close
                    className="hc-cao-btn is-cancel"
                    disabled={loading}
                  >
                    Cancel
                  </AlertDialog.Close>
                  <motion.button
                    type="button"
                    className={`hc-cao-btn ${isDanger ? "is-danger" : "is-primary"}`}
                    disabled={!canConfirm}
                    whileTap={prefersReduced || !canConfirm ? undefined : { scale: 0.96 }}
                    transition={BADGE_SPRING}
                    onClick={() => onConfirm(typed.trim() || undefined)}
                  >
                    {loading ? (
                      <Loader2 size={15} className="hc-cao-spin" aria-hidden="true" />
                    ) : needsMatch && canConfirm ? (
                      <motion.span
                        aria-hidden="true"
                        initial={prefersReduced ? false : { scale: 0, rotate: -20 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={BADGE_SPRING}
                        style={{ display: "inline-flex" }}
                      >
                        <Check size={15} strokeWidth={2.5} />
                      </motion.span>
                    ) : null}
                    <span>{confirmLabel}</span>
                  </motion.button>
                </>
              )}
            </div>
          </AlertDialog.Popup>
        </AlertDialog.Viewport>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
