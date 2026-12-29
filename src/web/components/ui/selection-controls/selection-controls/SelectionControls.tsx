import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React, { useId } from "react";
import { Checkbox } from "@base-ui/react/checkbox";
import { Select } from "@base-ui/react/select";
import { Switch } from "@base-ui/react/switch";
import { motion, useReducedMotion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";
import "./SelectionControls.css";

export interface SelectionOption {
  value: string;
  label: string;
  /** Optional inline micro-badge anchored inside the active segment (e.g. "4 pending"). */
  badge?: string;
  disabled?: boolean;
}

export interface SelectionControlsProps {
  /** Form field name. */
  name?: string;
  /** Options rendered by segmented or select modes. */
  options: SelectionOption[];
  /** Currently selected value (string for segmented/select; "true"/"false" for boolean/switch/checkbox). */
  value: string;
  /** Called when the selected value changes. */
  onChange: (nextValue: string) => void;
  /** Visual variant. */
  variant?: "segmented" | "switch" | "checkbox" | "select" | "boolean" | "enum";
  /** Disables interaction. */
  disabled?: boolean;
  /** Marks field as required. */
  required?: boolean;
  /** Optional validation error message. */
  error?: string;
  /** Optional label slot. */
  label?: React.ReactNode;
  /** Optional description slot. */
  description?: React.ReactNode;
  /** Optional error text slot override. */
  errorText?: React.ReactNode;
}

export function SelectionControls({
  name,
  options,
  value,
  onChange,
  variant = "segmented",
  disabled = false,
  required = false,
  error,
  label,
  description,
  errorText,
}: SelectionControlsProps) {
  const prefersReduced = useReducedMotion();
  const groupId = useId();
  const pillGroup = `hc-sc-pill-${groupId}`;
  const isChecked = value === "true" || value === "1" || value === "on";
  const hasError = Boolean(error || errorText);

  if (variant === "switch" || variant === "boolean") {
    return (
      <div className={`hc-sc-field${hasError ? " has-error" : ""}${disabled ? " is-disabled" : ""}`}>
        <label className="hc-sc-row" htmlFor={groupId}>
          <span className="hc-sc-copy">
            {label ? <span className="hc-sc-label">{label}</span> : null}
            {description ? <span className="hc-sc-desc">{description}</span> : null}
          </span>
          <Switch.Root
            id={groupId}
            name={name}
            checked={isChecked}
            disabled={disabled}
            required={required}
            onCheckedChange={(checked) => onChange(String(checked))}
            className="hc-sc-switch"
          >
            <Switch.Thumb className="hc-sc-switch-thumb" />
          </Switch.Root>
        </label>
        {hasError ? (
          <p className="hc-sc-error" role="alert">
            {errorText ?? error}
          </p>
        ) : null}
      </div>
    );
  }

  if (variant === "checkbox") {
    return (
      <div className={`hc-sc-field${hasError ? " has-error" : ""}${disabled ? " is-disabled" : ""}`}>
        <label className="hc-sc-row is-start" htmlFor={groupId}>
          <Checkbox.Root
            id={groupId}
            name={name}
            checked={isChecked}
            disabled={disabled}
            required={required}
            onCheckedChange={(checked) => onChange(String(checked))}
            className="hc-sc-checkbox"
          >
            <Checkbox.Indicator className="hc-sc-checkbox-ind">
              <Check size={13} strokeWidth={2.8} aria-hidden="true" />
            </Checkbox.Indicator>
          </Checkbox.Root>
          <span className="hc-sc-copy">
            {label ? <span className="hc-sc-label">{label}</span> : null}
            {description ? <span className="hc-sc-desc">{description}</span> : null}
          </span>
        </label>
        {hasError ? (
          <p className="hc-sc-error" role="alert">
            {errorText ?? error}
          </p>
        ) : null}
      </div>
    );
  }

  if (variant === "select" || variant === "enum") {
    return (
      <div className={`hc-sc-field${hasError ? " has-error" : ""}${disabled ? " is-disabled" : ""}`}>
        {label ? <span className="hc-sc-label">{label}</span> : null}
        <Select.Root
          name={name}
          value={value}
          disabled={disabled}
          required={required}
          onValueChange={(next) => {
            if (typeof next === "string") onChange(next);
          }}
        >
          <Select.Trigger className="hc-sc-select-trigger" aria-invalid={hasError || undefined}>
            <Select.Value placeholder="Choose an option" />
            <Select.Icon className="hc-sc-select-icon">
              <ChevronDown size={15} strokeWidth={2} aria-hidden="true" />
            </Select.Icon>
          </Select.Trigger>
          <Select.Portal>
            <Select.Positioner sideOffset={6} className="hc-sc-select-pos">
              <Select.Popup className="hc-sc-select-popup">
                <Select.List className="hc-sc-select-list">
                  {options.map((opt) => (
                    <Select.Item
                      key={opt.value}
                      value={opt.value}
                      disabled={opt.disabled}
                      className="hc-sc-select-item"
                    >
                      <Select.ItemText>{opt.label}</Select.ItemText>
                      <Select.ItemIndicator className="hc-sc-select-check">
                        <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                      </Select.ItemIndicator>
                    </Select.Item>
                  ))}
                </Select.List>
              </Select.Popup>
            </Select.Positioner>
          </Select.Portal>
        </Select.Root>
        {description ? <span className="hc-sc-desc">{description}</span> : null}
        {hasError ? (
          <p className="hc-sc-error" role="alert">
            {errorText ?? error}
          </p>
        ) : null}
      </div>
    );
  }

  // Default: Invoyr-inspired capsule segmented toggle with gliding motion/react pill
  return (
    <div className={`hc-sc-field${hasError ? " has-error" : ""}${disabled ? " is-disabled" : ""}`}>
      {label ? <span className="hc-sc-label">{label}</span> : null}
      <div className="hc-sc-capsule" role="radiogroup" aria-label={typeof label === "string" ? label : "Options"}>
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={disabled || opt.disabled}
              className={`hc-sc-seg${active ? " is-active" : ""}`}
              onClick={() => onChange(opt.value)}
            >
              {active ? (
                <motion.span
                  layoutId={pillGroup}
                  className="hc-sc-seg-pill"
                  transition={
                    prefersReduced
                      ? { duration: MOTION_DURATION.micro }
                      : { type: "spring", stiffness: 460, damping: 36 }
                  }
                  aria-hidden="true"
                />
              ) : null}
              <span className="hc-sc-seg-content">
                <span>{opt.label}</span>
                {opt.badge ? (
                  <span className={`hc-sc-seg-badge${active ? " is-active" : ""}`}>
                    {opt.badge}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
      {description ? <span className="hc-sc-desc">{description}</span> : null}
      {hasError ? (
        <p className="hc-sc-error" role="alert">
          {errorText ?? error}
        </p>
      ) : null}
    </div>
  );
}
