import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React from "react";
import { Field } from "@base-ui/react/field";
import { PasswordFieldPreview as PasswordField } from "@base-ui/react/password-field";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import "./TextInputFamily.css";

const ERROR_SPRING = { type: "spring" as const, stiffness: 460, damping: 26, mass: 0.8 };
const ICON_SPRING = { type: "spring" as const, stiffness: 500, damping: 28 };

export type TextInputVariant = "text" | "id" | "url" | "secret" | "long_text";

export interface TextInputFamilyProps {
  /** Form field name. */
  name: string;
  /** Visible top-left field label. */
  label: string;
  /** Controlled text value. */
  value: string;
  /** Change callback emitting raw string value. */
  onChange: (nextValue: string) => void;
  /** Input variant controlling semantics and layout. */
  variant?: TextInputVariant;
  /** Placeholder text when empty. */
  placeholder?: string;
  /** Marks field as required. */
  required?: boolean;
  /** Disables interaction. */
  disabled?: boolean;
  /** Validation error message; displays inline crimson state. */
  error?: string;
  /** Optional leading adornment slot (icon or prefix). */
  leadingAdornment?: React.ReactNode;
  /** Optional helper copy slot below the input. */
  helperText?: React.ReactNode;
  /** Optional custom error text slot overriding default error copy. */
  errorText?: React.ReactNode;
}

export function TextInputFamily({
  name,
  label,
  value,
  onChange,
  variant = "text",
  placeholder,
  required = false,
  disabled = false,
  error,
  leadingAdornment,
  helperText,
  errorText,
}: TextInputFamilyProps) {
  const prefersReduced = useReducedMotion();
  const hasError = Boolean(error || errorText);
  const inputType = variant === "url" ? "url" : "text";
  const isMono = variant === "id" || variant === "url";

  return (
    <Field.Root
      name={name}
      invalid={hasError}
      disabled={disabled}
      className={`hc-tif-field${hasError ? " has-error" : ""}${disabled ? " is-disabled" : ""}`}
    >
      <Field.Label className="hc-tif-label">{label}</Field.Label>

      {variant === "secret" ? (
        <PasswordField.Root disabled={disabled}>
          <PasswordField.Group className="hc-tif-group">
            {leadingAdornment ? (
              <span className="hc-tif-adorn" aria-hidden="true">
                {leadingAdornment}
              </span>
            ) : null}
            <PasswordField.Input
              value={value}
              onChange={(e) => onChange(e.target.value)}
              required={required}
              placeholder={placeholder}
              className="hc-tif-input"
              aria-invalid={hasError || undefined}
            />
            <PasswordField.Toggle
              className="hc-tif-toggle"
              aria-label="Toggle secret visibility"
            >
              <PasswordField.ToggleIndicator
                render={(_, state) => (
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={state.revealed ? "hide" : "show"}
                      style={{ display: "inline-flex" }}
                      initial={prefersReduced ? false : { opacity: 0, scale: 0.78, rotate: -10 }}
                      animate={{ opacity: 1, scale: 1, rotate: 0 }}
                      exit={prefersReduced ? undefined : { opacity: 0, scale: 0.78, rotate: 10 }}
                      transition={prefersReduced ? { duration: MOTION_DURATION.instant } : ICON_SPRING}
                    >
                      {state.revealed ? (
                        <EyeOff size={16} strokeWidth={1.9} aria-hidden="true" />
                      ) : (
                        <Eye size={16} strokeWidth={1.9} aria-hidden="true" />
                      )}
                    </motion.span>
                  </AnimatePresence>
                )}
              />
            </PasswordField.Toggle>
          </PasswordField.Group>
        </PasswordField.Root>
      ) : variant === "long_text" ? (
        <div className="hc-tif-group is-multiline">
          <textarea
            name={name}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            rows={3}
            className="hc-tif-textarea"
            aria-invalid={hasError || undefined}
          />
        </div>
      ) : (
        <div className="hc-tif-group">
          {leadingAdornment ? (
            <span className="hc-tif-adorn" aria-hidden="true">
              {leadingAdornment}
            </span>
          ) : null}
          <Field.Control
            type={inputType}
            value={value}
            onValueChange={onChange}
            placeholder={placeholder}
            required={required}
            disabled={disabled}
            className={`hc-tif-input${isMono ? " is-mono" : ""}`}
          />
        </div>
      )}

      {helperText ? (
        <Field.Description className="hc-tif-helper">
          {helperText}
        </Field.Description>
      ) : null}

      <AnimatePresence initial={false}>
        {hasError ? (
          <motion.p
            key={String(errorText ?? error)}
            role="alert"
            className="hc-tif-error"
            initial={prefersReduced ? false : { opacity: 0, y: 4, x: -4 }}
            animate={
              prefersReduced
                ? { opacity: 1 }
                : { opacity: 1, y: 0, x: [0, -3, 3, -1, 0] }
            }
            exit={prefersReduced ? undefined : { opacity: 0, y: -3 }}
            transition={prefersReduced ? { duration: MOTION_DURATION.micro } : ERROR_SPRING}
          >
            <AlertCircle size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>{errorText ?? error}</span>
          </motion.p>
        ) : null}
      </AnimatePresence>
    </Field.Root>
  );
}
