import { MOTION_DURATION } from "../../../../lib/motionTokens";
import React from "react";
import NumberFlow, { type Format } from "@number-flow/react";
import { motion, useReducedMotion } from "motion/react";
import "./TypographySystem.css";

export type TypographyVariant =
  | "display"
  | "heading"
  | "title"
  | "body"
  | "caption"
  | "label"
  | "mono"
  | "tabular_numeric";

export type TypographyWeight = "regular" | "medium" | "semibold" | "bold";
export type TypographyAlign = "start" | "center" | "end";
export type TypographyTone = "primary" | "muted" | "brand" | "success" | "danger";

export interface TypographySystemProps {
  /** Semantic type role matching the 4-step operational scale. */
  variant?: TypographyVariant;
  /** Optional explicit font weight override (never animated). */
  weight?: TypographyWeight;
  /** Text alignment inside its container. */
  align?: TypographyAlign;
  /** Semantic ink color slot (zero raw hex literals). */
  tone?: TypographyTone;
  /** Truncate single-line overflow cleanly with ellipsis. */
  truncate?: boolean;
  /** Rendered semantic HTML element. */
  as?: "h1" | "h2" | "h3" | "p" | "span" | "div" | "code";
  /** Optional live numeric value rendered with @number-flow/react odometer roll. */
  value?: number;
  /** Optional Intl number format options for rolling numeric values. */
  format?: Format;
  /** Optional prefix (e.g. currency symbol) for rolling numeric values. */
  prefix?: string;
  /** Optional suffix (e.g. unit label) for rolling numeric values. */
  suffix?: string;
  /** Text or tabular numeric content. */
  children?: React.ReactNode;
}

const DEFAULT_TAGS: Record<TypographyVariant, TypographySystemProps["as"]> = {
  display: "h1",
  heading: "h2",
  title: "h3",
  body: "p",
  caption: "span",
  label: "span",
  mono: "code",
  tabular_numeric: "span",
};

export function TypographySystem({
  variant = "body",
  weight,
  align = "start",
  tone = "primary",
  truncate = false,
  as,
  value,
  format,
  prefix,
  suffix,
  children,
}: TypographySystemProps) {
  const prefersReduced = useReducedMotion();
  const Tag = as ?? DEFAULT_TAGS[variant] ?? "span";
  const classes = [
    "hc-ts",
    `hc-ts-${variant}`,
    weight ? `hc-ts-w-${weight}` : "",
    `hc-ts-align-${align}`,
    `hc-ts-tone-${tone}`,
    truncate ? "hc-ts-truncate" : "",
  ]
    .filter(Boolean)
    .join(" ");

  if (typeof value === "number") {
    return (
      <motion.span
        className={classes}
        initial={prefersReduced ? false : { opacity: 0.9, y: 2 }}
        animate={{ opacity: 1, y: 0 }}
        transition={prefersReduced ? { duration: MOTION_DURATION.micro } : { duration: MOTION_DURATION.normal, ease: [0.2, 0.8, 0.2, 1] }}
      >
        <NumberFlow
          value={value}
          format={format}
          prefix={prefix}
          suffix={suffix}
          animated={!prefersReduced}
        />
      </motion.span>
    );
  }

  return <Tag className={classes}>{children}</Tag>;
}

export interface RollingNumberProps {
  value: number;
  format?: Format;
  prefix?: string;
  suffix?: string;
  tone?: TypographyTone;
}

/** Dedicated tabular odometer number powered by @number-flow/react. */
export function RollingNumber({
  value,
  format,
  prefix,
  suffix,
  tone = "primary",
}: RollingNumberProps) {
  const prefersReduced = useReducedMotion();
  return (
    <span className={`hc-ts hc-ts-tabular_numeric hc-ts-tone-${tone}`}>
      <NumberFlow
        value={value}
        format={format}
        prefix={prefix}
        suffix={suffix}
        animated={!prefersReduced}
      />
    </span>
  );
}

export default TypographySystem;
