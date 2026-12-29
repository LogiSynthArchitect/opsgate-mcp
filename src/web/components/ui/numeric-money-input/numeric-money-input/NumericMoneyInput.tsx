import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useId } from "react";
import { NumberField } from "@base-ui/react/number-field";
import NumberFlow, { type Format } from "@number-flow/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertCircle, ArrowRight, Info, Minus, Plus } from "lucide-react";
import "./NumericMoneyInput.css";

export type NumericMoneyVariant = "money" | "number";

export interface NumericMoneyInputProps {
  /** Form field name submitted via hidden input. */
  name: string;
  /** Controlled integer cents (when variant="money") or raw number (when variant="number"). */
  value: number | null;
  /** Called with exact integer cents (no float drift) or raw number when changed. */
  onChange: (nextValue: number | null) => void;
  /** "money" stores whole cents and formats as currency; "number" formats as plain numeric value. */
  variant?: NumericMoneyVariant;
  /** Visible label for the input field (supports drag-scrubbing via Base UI ScrubArea). */
  label?: string;
  /** ISO 4217 currency code for money variant (default "USD"). */
  currency?: string;
  /** Display name shown in the companion unit box (e.g. "US Dollar"). */
  unitLabel?: string;
  /** Optional minimum value (in cents for money, or raw units for number). */
  min?: number;
  /** Optional maximum value (in cents for money, or raw units for number). */
  max?: number;
  /** Step increment for arrows and +/- buttons (in cents for money, default 100 = $1.00). */
  step?: number;
  /** Marks field as required for form validation. */
  required?: boolean;
  /** Disables interaction. */
  disabled?: boolean;
  /** Optional validation error message; triggers crimson hairline and slide-up feedback. */
  error?: string;
  /** Optional prefix adornment slot (defaults to currency symbol in money mode). */
  prefix?: React.ReactNode;
  /** Optional suffix adornment slot inside the input box. */
  suffix?: React.ReactNode;
  /** Optional helper/policy footnote slot beneath the metadata line. */
  helperText?: React.ReactNode;
}

function currencySymbol(code: string): string {
  try {
    const parts = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).formatToParts(0);
    return parts.find((p) => p.type === "currency")?.value ?? code;
  } catch {
    return code;
  }
}

function centsToMajor(cents: number): number {
  return Math.round(cents) / 100;
}

function majorToCents(major: number): number {
  return Math.round((major + Number.EPSILON) * 100);
}

function formatMoneyMajor(major: number, currency: string): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(major);
}

export function NumericMoneyInput({
  name,
  value,
  onChange,
  variant = "money",
  label,
  currency = "USD",
  unitLabel = "US Dollar",
  min,
  max,
  step,
  required = false,
  disabled = false,
  error,
  prefix,
  suffix,
  helperText,
}: NumericMoneyInputProps) {
  const prefersReduced = useReducedMotion();
  const fieldId = useId();
  const helperId = useId();
  const errorId = useId();

  const isMoney = variant === "money";
  const resolvedStep = step ?? (isMoney ? 100 : 1);
  const majorValue = value === null ? null : isMoney ? centsToMajor(value) : value;
  const majorMin = typeof min === "number" ? (isMoney ? centsToMajor(min) : min) : undefined;
  const majorMax = typeof max === "number" ? (isMoney ? centsToMajor(max) : max) : undefined;
  const majorStep = isMoney ? centsToMajor(resolvedStep) : resolvedStep;

  const overMax =
    typeof value === "number" && typeof max === "number" && value > max;
  const underMin =
    typeof value === "number" && typeof min === "number" && value < min;
  const autoError =
    error ??
    (overMax && typeof majorMax === "number"
      ? `Exceeds maximum limit of ${isMoney ? formatMoneyMajor(majorMax, currency) : majorMax.toLocaleString("en-US")}.`
      : underMin && typeof majorMin === "number"
        ? `Must be at least ${isMoney ? formatMoneyMajor(majorMin, currency) : majorMin.toLocaleString("en-US")}.`
        : undefined);
  const hasError = Boolean(autoError);

  const resolvedPrefix = prefix ?? (isMoney ? currencySymbol(currency) : null);
  const resolvedLabel =
    label ?? (isMoney ? `Amount (${currency})` : "Numeric value");

  const nfFormat: Format = isMoney
    ? {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }
    : {
        maximumFractionDigits: 2,
      };

  const fieldFormat: Intl.NumberFormatOptions = isMoney
    ? {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
        useGrouping: true,
      }
    : {
        maximumFractionDigits: 4,
        useGrouping: true,
      };

  const describedBy = [helperText ? helperId : null, hasError ? errorId : null]
    .filter(Boolean)
    .join(" ");

  const rawDisplay = value ?? 0;

  return (
    <motion.section
      className={`hc-nmi-card${hasError ? " has-error" : ""}${disabled ? " is-disabled" : ""}`}
      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReduced
          ? { duration: MOTION_DURATION.micro }
          : { duration: MOTION_DURATION.normal, ease: [0.22, 1, 0.36, 1] }
      }
      aria-label={resolvedLabel}
    >
      <div className="hc-nmi-row">
        <NumberField.Root
          id={fieldId}
          name={name}
          value={majorValue}
          min={majorMin}
          max={majorMax}
          step={majorStep}
          smallStep={isMoney ? 0.01 : 0.1}
          largeStep={majorStep * 10}
          allowOutOfRange
          required={required}
          disabled={disabled}
          format={fieldFormat}
          onValueChange={(nextMajor) => {
            if (nextMajor === null || Number.isNaN(nextMajor)) {
              onChange(null);
              return;
            }
            onChange(isMoney ? majorToCents(nextMajor) : nextMajor);
          }}
          className="hc-nmi-field"
        >
          <NumberField.ScrubArea className="hc-nmi-label-area">
            <label htmlFor={fieldId} className="hc-nmi-label">
              {resolvedLabel}
            </label>
            <NumberField.ScrubAreaCursor className="hc-nmi-scrub-cursor" />
          </NumberField.ScrubArea>

          <NumberField.Group className="hc-nmi-group">
            {resolvedPrefix ? (
              <span className="hc-nmi-prefix" aria-hidden="true">
                {resolvedPrefix}
              </span>
            ) : null}

            <NumberField.Input
              className="hc-nmi-input"
              placeholder={isMoney ? "0.00" : "0"}
              aria-invalid={hasError || undefined}
              aria-describedby={describedBy || undefined}
            />

            {suffix ? <span className="hc-nmi-suffix">{suffix}</span> : null}

            <div className="hc-nmi-steppers">
              <NumberField.Decrement
                className="hc-nmi-step-btn"
                aria-label={`Decrease ${resolvedLabel}`}
              >
                <Minus size={14} strokeWidth={2.2} aria-hidden="true" />
              </NumberField.Decrement>
              <NumberField.Increment
                className="hc-nmi-step-btn"
                aria-label={`Increase ${resolvedLabel}`}
              >
                <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
              </NumberField.Increment>
            </div>
          </NumberField.Group>
        </NumberField.Root>

        <div className="hc-nmi-arrow" aria-hidden="true">
          <ArrowRight size={20} strokeWidth={1.9} />
        </div>

        <div className="hc-nmi-unit-col">
          <span className="hc-nmi-label">
            {isMoney ? "Settlement unit" : "Format"}
          </span>
          <div className="hc-nmi-unit-box" aria-live="polite">
            <span className="hc-nmi-unit-badge" aria-hidden="true">
              {isMoney ? currency.slice(0, 2) : "#"}
            </span>
            <span className="hc-nmi-unit-text">
              <strong>{isMoney ? currency : "Exact"}</strong>
              <span className="hc-nmi-unit-sep" aria-hidden="true">
                {" "}-{" "}
              </span>
              <span>{isMoney ? unitLabel : "Ledger number"}</span>
            </span>
          </div>
        </div>
      </div>

      <div className="hc-nmi-readout">
        <span className="hc-nmi-live-value">
          <NumberFlow
            value={isMoney ? centsToMajor(rawDisplay) : rawDisplay}
            format={nfFormat}
            animated={!prefersReduced}
          />
        </span>
        <span className="hc-nmi-equivalence">
          {isMoney
            ? `= ${rawDisplay.toLocaleString("en-US")} exact cents`
            : `= ${rawDisplay.toLocaleString("en-US")} units`}
        </span>
      </div>

      <div className="hc-nmi-meta">
        <span>
          {typeof majorMin === "number"
            ? `Min ${isMoney ? formatMoneyMajor(majorMin, currency) : majorMin.toLocaleString("en-US")}`
            : "No minimum"}
          {" · "}
          {typeof majorMax === "number"
            ? `Max ${isMoney ? formatMoneyMajor(majorMax, currency) : majorMax.toLocaleString("en-US")}`
            : "No maximum"}
        </span>
        <span>
          Step{" "}
          {isMoney
            ? formatMoneyMajor(majorStep, currency)
            : majorStep.toLocaleString("en-US")}
        </span>
      </div>

      <AnimatePresence initial={false}>
        {hasError ? (
          <motion.p
            key="nmi-error"
            id={errorId}
            role="alert"
            className="hc-nmi-error"
            initial={prefersReduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={
              prefersReduced
                ? { duration: MOTION_DURATION.micro }
                : { type: "spring", stiffness: 460, damping: 32 }
            }
          >
            <AlertCircle size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>{autoError}</span>
          </motion.p>
        ) : null}
      </AnimatePresence>

      {helperText ? (
        <p id={helperId} className="hc-nmi-helper">
          <Info size={14} strokeWidth={1.9} aria-hidden="true" />
          <span>{helperText}</span>
        </p>
      ) : null}
    </motion.section>
  );
}
