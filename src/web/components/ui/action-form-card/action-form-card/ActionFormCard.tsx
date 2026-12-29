import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useId } from "react";
import { Button } from "@base-ui/react/button";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import "./ActionFormCard.css";

export type FormCardStatus = "idle" | "submitting" | "error" | "success";

export interface ActionFormFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "email" | "number" | "tel" | "url";
  placeholder?: string;
  hint?: string;
  error?: string;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  numeric?: boolean;
}

const SPRING_SNAP = {
  type: "spring" as const,
  stiffness: 420,
  damping: 30,
  mass: 0.85,
};

export function ActionFormField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  hint,
  error,
  prefix,
  suffix,
  numeric = false,
}: ActionFormFieldProps) {
  const prefersReduced = useReducedMotion();
  const inputId = useId();
  const noteId = `${inputId}-note`;
  const hasError = Boolean(error);

  return (
    <div className={hasError ? "hc-fc-field is-invalid" : "hc-fc-field"}>
      <label className="hc-fc-label" htmlFor={inputId}>
        {label}
      </label>
      <div className={numeric ? "hc-fc-well is-numeric" : "hc-fc-well"}>
        {prefix ? <span className="hc-fc-affix">{prefix}</span> : null}
        <input
          id={inputId}
          type={type}
          value={value}
          placeholder={placeholder}
          aria-invalid={hasError || undefined}
          aria-describedby={hint || error ? noteId : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={numeric ? "hc-fc-input is-numeric" : "hc-fc-input"}
        />
        {suffix ? <span className="hc-fc-affix">{suffix}</span> : null}
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {hasError ? (
          <motion.p
            key="error"
            id={noteId}
            className="hc-fc-error"
            role="alert"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -2 }}
            transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { duration: MOTION_DURATION.quick }}
          >
            <AlertCircle size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>{error}</span>
          </motion.p>
        ) : hint ? (
          <motion.p
            key="hint"
            id={noteId}
            className="hc-fc-hint"
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: MOTION_DURATION.fast }}
          >
            {hint}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export interface ActionFormCardProps {
  title: string;
  subtitle?: string;
  submitLabel?: string;
  status?: FormCardStatus;
  disabled?: boolean;
  onSubmit?: (event: React.FormEvent<HTMLFormElement>) => void;
  header?: React.ReactNode;
  fields: React.ReactNode;
  summary?: React.ReactNode;
  callout?: React.ReactNode;
  secondaryAction?: React.ReactNode;
}

export function ActionFormCard({
  title,
  subtitle,
  submitLabel = "Continue",
  status = "idle",
  disabled = false,
  onSubmit,
  header,
  fields,
  summary,
  callout,
  secondaryAction,
}: ActionFormCardProps) {
  const prefersReduced = useReducedMotion();
  const headingId = useId();
  const isSubmitting = status === "submitting";
  const isSuccess = status === "success";
  const isError = status === "error";

  const buttonClasses = [
    "hc-fc-submit",
    isSuccess ? "is-success" : "",
    isSubmitting ? "is-submitting" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <motion.form
      className={isError ? "hc-fc-card is-error" : "hc-fc-card"}
      aria-labelledby={headingId}
      aria-busy={isSubmitting || undefined}
      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { duration: MOTION_DURATION.normal, ease: [0.22, 1, 0.36, 1] }}
      onSubmit={(event) => {
        if (!onSubmit) return;
        onSubmit(event);
      }}
      noValidate
    >
      <div className="hc-fc-head">
        {header ?? (
          <>
            <h2 id={headingId} className="hc-fc-title">
              {title}
            </h2>
            {subtitle ? <p className="hc-fc-subtitle">{subtitle}</p> : null}
          </>
        )}
      </div>

      <div className="hc-fc-body">
        <div className="hc-fc-fields">{fields}</div>
        {summary ? <div className="hc-fc-summary">{summary}</div> : null}
        {callout ? <div className="hc-fc-callout">{callout}</div> : null}

        <div className="hc-fc-actions">
          <motion.span
            whileTap={disabled || isSubmitting || prefersReduced ? undefined : { scale: 0.98 }}
            transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_SNAP}
            style={{ display: "flex", width: "100%" }}
          >
            <Button
              type="submit"
              disabled={disabled || isSubmitting}
              className={buttonClasses}
            >
              <AnimatePresence mode="wait" initial={false}>
                {isSuccess ? (
                  <motion.span
                    key="success"
                    className="hc-fc-submit-content is-done"
                    initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={prefersReduced ? { duration: MOTION_DURATION.micro } : SPRING_SNAP}
                  >
                    <Check size={17} strokeWidth={2.6} aria-hidden="true" />
                    <span>Saved</span>
                  </motion.span>
                ) : isSubmitting ? (
                  <motion.span
                    key="submitting"
                    className="hc-fc-submit-content"
                    initial={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { duration: MOTION_DURATION.fast }}
                  >
                    <motion.span
                      style={{ display: "inline-flex" }}
                      animate={prefersReduced ? undefined : { rotate: 360 }}
                      transition={prefersReduced ? undefined : { duration: MOTION_DURATION.pulse, ease: "linear", repeat: Infinity }}
                    >
                      <Loader2 size={16} strokeWidth={2.2} aria-hidden="true" />
                    </motion.span>
                    <span>Working...</span>
                  </motion.span>
                ) : (
                  <motion.span
                    key="idle"
                    className="hc-fc-submit-content"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: MOTION_DURATION.snappy }}
                  >
                    {submitLabel}
                  </motion.span>
                )}
              </AnimatePresence>
            </Button>
          </motion.span>
          {secondaryAction ? (
            <div className="hc-fc-secondary">{secondaryAction}</div>
          ) : null}
        </div>
      </div>
    </motion.form>
  );
}
